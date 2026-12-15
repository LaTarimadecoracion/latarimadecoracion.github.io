/**
 * ============================================================================
 * CLOUDFLARE WORKER — PASARELA MERCADO PAGO + GESTOR DE PEDIDOS (KV)
 * ============================================================================
 * LA TARIMA DECORACIÓN
 * ============================================================================
 */

export default {
  async fetch(request, env) {
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Token, X-Admin-Email'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // -------------------------------------------------------------
      // 1. GET / o GET /status — Chequeo de salud del Worker
      // -------------------------------------------------------------
      if (request.method === 'GET' && (path === '/' || path === '/status')) {
        return new Response(JSON.stringify({
          success: true,
          service: 'La Tarima Cloudflare Worker (MP + Tracking)',
          kv_ready: !!env.ORDERS_KV,
          mp_ready: !!env.MP_ACCESS_TOKEN,
          timestamp: new Date().toISOString()
        }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      // -------------------------------------------------------------
      // 1b. GET /geo — Geolocalización automática por IP (Cloudflare cf)
      // -------------------------------------------------------------
      if (request.method === 'GET' && path === '/geo') {
        const cf = request.cf || {};
        return new Response(JSON.stringify({
          success: true,
          city: cf.city || '',
          region: cf.region || '',
          postalCode: cf.postalCode || '',
          country: cf.country || ''
        }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      // Helper interno para leer mapa de pedidos eliminados (tombstones)
      const getDeletedOrdersMap = async () => {
        if (!env.ORDERS_KV) return {};
        try {
          const rawDel = await env.ORDERS_KV.get('orders:deleted');
          return rawDel ? (JSON.parse(rawDel) || {}) : {};
        } catch (_) {
          return {};
        }
      };

      const noStoreHeaders = {
        ...corsHeaders,
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, no-cache, must-revalidate'
      };

      // -------------------------------------------------------------
      // 2. GET /pedidos?id=LT-... — Consulta de estado de pedido (Cliente)
      // -------------------------------------------------------------
      if (request.method === 'GET' && path.startsWith('/pedidos')) {
        const orderId = (url.searchParams.get('id') || '').trim();
        if (!orderId) {
          return new Response(JSON.stringify({ success: false, message: 'Falta parámetro ?id=' }), {
            status: 400,
            headers: noStoreHeaders
          });
        }

        if (!env.ORDERS_KV) {
          return new Response(JSON.stringify({ success: false, message: 'Base de datos KV no conectada' }), {
            status: 500,
            headers: noStoreHeaders
          });
        }

        const deletedMap = await getDeletedOrdersMap();
        const raw = await env.ORDERS_KV.get('order:' + orderId);
        if (!raw) {
          const isDeleted = Boolean(deletedMap[orderId] || deletedMap[orderId.toUpperCase()]);
          return new Response(JSON.stringify({
            success: false,
            deleted: isDeleted,
            deletedAt: deletedMap[orderId] || deletedMap[orderId.toUpperCase()] || null,
            message: isDeleted ? 'Pedido eliminado' : 'Pedido no encontrado'
          }), {
            status: 404,
            headers: noStoreHeaders
          });
        }

        const order = JSON.parse(raw);
        const delTs = deletedMap[orderId] || deletedMap[orderId.toUpperCase()] || 0;
        const ordTs = Number(order.updatedAt || order.createdAt || 0);
        if (delTs && delTs >= ordTs) {
          return new Response(JSON.stringify({
            success: false,
            deleted: true,
            deletedAt: delTs,
            message: 'Pedido eliminado'
          }), {
            status: 404,
            headers: noStoreHeaders
          });
        }

        return new Response(JSON.stringify({ success: true, order }), {
          status: 200,
          headers: noStoreHeaders
        });
      }

      // -------------------------------------------------------------
      // 2b. GET /mis-pedidos?email=... — Listado de pedidos de un cliente
      // -------------------------------------------------------------
      if (request.method === 'GET' && path === '/mis-pedidos') {
        const email = (url.searchParams.get('email') || '').trim().toLowerCase();
        if (!email) {
          return new Response(JSON.stringify({ success: false, message: 'Falta parámetro ?email=' }), {
            status: 400,
            headers: noStoreHeaders
          });
        }
        if (!env.ORDERS_KV) {
          return new Response(JSON.stringify({ success: true, orders: [], deletedIds: {} }), {
            status: 200,
            headers: noStoreHeaders
          });
        }
        const deletedMap = await getDeletedOrdersMap();
        const list = await env.ORDERS_KV.list({ prefix: 'order:' });
        const clientOrders = [];
        for (const key of list.keys) {
          const itemRaw = await env.ORDERS_KV.get(key.name);
          if (itemRaw) {
            try {
              const ord = JSON.parse(itemRaw);
              if (ord && ord.id) {
                const delTs = deletedMap[String(ord.id)] || deletedMap[String(ord.id).toUpperCase()] || 0;
                const ordTs = Number(ord.updatedAt || ord.createdAt || 0);
                if (delTs && delTs >= ordTs) continue;
                if (ord.clientEmail && ord.clientEmail.trim().toLowerCase() === email) {
                  clientOrders.push(ord);
                }
              }
            } catch (e) {}
          }
        }
        clientOrders.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        return new Response(JSON.stringify({ success: true, orders: clientOrders, deletedIds: deletedMap }), {
          status: 200,
          headers: noStoreHeaders
        });
      }

      // -------------------------------------------------------------
      // 2c. GET & POST /perfil-cliente — Perfil de Entrega sincronizado por email
      // -------------------------------------------------------------
      if (path === '/perfil-cliente') {
        if (request.method === 'GET') {
          const email = (url.searchParams.get('email') || '').trim().toLowerCase();
          if (!email) {
            return new Response(JSON.stringify({ success: false, message: 'Falta parámetro ?email=' }), {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
          }
          if (!env.ORDERS_KV) {
            return new Response(JSON.stringify({ success: true, profile: null }), {
              status: 200,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
          }
          const rawProfile = await env.ORDERS_KV.get('client_profile:' + email);
          const profile = rawProfile ? JSON.parse(rawProfile) : null;
          return new Response(JSON.stringify({ success: true, profile }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }

        if (request.method === 'POST') {
          const body = await request.json();
          const email = (body && body.email ? String(body.email) : '').trim().toLowerCase();
          if (!email || !body.profile || typeof body.profile !== 'object') {
            return new Response(JSON.stringify({ success: false, message: 'Faltan email o profile' }), {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
          }
          if (!env.ORDERS_KV) {
            return new Response(JSON.stringify({ success: false, message: 'KV no configurado' }), {
              status: 500,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
          }
          const cleanProfile = {
            avatar: String(body.profile.avatar || '').slice(0, 150000),
            name: String(body.profile.name || '').trim().slice(0, 120),
            phone: String(body.profile.phone || '').trim().slice(0, 40),
            email: email,
            address: String(body.profile.address || '').trim().slice(0, 200),
            zipCode: String(body.profile.zipCode || '').trim().slice(0, 10),
            locality: String(body.profile.locality || '').trim().slice(0, 100),
            province: String(body.profile.province || '').trim().slice(0, 100),
            deliveryNotes: String(body.profile.deliveryNotes || '').trim().slice(0, 250),
            razonSocial: String(body.profile.razonSocial || '').trim().slice(0, 150),
            cuit: String(body.profile.cuit || '').trim().slice(0, 30),
            dirFiscal: String(body.profile.dirFiscal || '').trim().slice(0, 200),
            updatedAt: Date.now()
          };
          await env.ORDERS_KV.put('client_profile:' + email, JSON.stringify(cleanProfile));
          return new Response(JSON.stringify({ success: true, profile: cleanProfile }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
      }

      // -------------------------------------------------------------
      // 2d. GET & POST /carrito-cliente — Carrito sincronizado por email
      // -------------------------------------------------------------
      if (path === '/carrito-cliente') {
        if (request.method === 'GET') {
          const email = (url.searchParams.get('email') || '').trim().toLowerCase();
          if (!email) {
            return new Response(JSON.stringify({ success: false, message: 'Falta parámetro ?email=' }), {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
          }
          if (!env.ORDERS_KV) {
            return new Response(JSON.stringify({ success: true, items: [], updatedAt: 0 }), {
              status: 200,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
          }
          const rawCart = await env.ORDERS_KV.get('client_cart:' + email);
          const parsedCart = rawCart ? JSON.parse(rawCart) : null;
          return new Response(JSON.stringify({
            success: true,
            items: (parsedCart && Array.isArray(parsedCart.items)) ? parsedCart.items : [],
            updatedAt: (parsedCart && parsedCart.updatedAt) ? parsedCart.updatedAt : 0
          }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }

        if (request.method === 'POST') {
          const body = await request.json();
          const email = (body && body.email ? String(body.email) : '').trim().toLowerCase();
          if (!email || !Array.isArray(body.items)) {
            return new Response(JSON.stringify({ success: false, message: 'Faltan email o items[]' }), {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
          }
          if (!env.ORDERS_KV) {
            return new Response(JSON.stringify({ success: false, message: 'KV no configurado' }), {
              status: 500,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
          }
          const cleanItems = body.items.slice(0, 80).map((it) => ({
            id: String(it.id || '').slice(0, 80),
            title: String(it.title || '').trim().slice(0, 180),
            acabado: String(it.acabado || 'Único').trim().slice(0, 80),
            medida: String(it.medida || '').trim().slice(0, 80),
            opcion: String(it.opcion || '').trim().slice(0, 80),
            opcionLabel: String(it.opcionLabel || '').trim().slice(0, 80),
            image: String(it.image || '').slice(0, 300),
            catName: String(it.catName || 'Catálogo').trim().slice(0, 100),
            qty: Math.max(1, Math.min(50, parseInt(it.qty, 10) || 1)),
            price: it.price !== undefined && it.price !== null && it.price !== '' ? Number(it.price) : null,
            customCuts: Array.isArray(it.customCuts) ? it.customCuts.slice(0, 30) : undefined
          })).filter((it) => it.id);

          const updatedAt = Date.now();
          await env.ORDERS_KV.put('client_cart:' + email, JSON.stringify({ items: cleanItems, updatedAt }));
          return new Response(JSON.stringify({ success: true, items: cleanItems, updatedAt }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
      }

      // -------------------------------------------------------------
      // 3. GET /admin/pedidos — Listado de pedidos para el Admin (+ tombstones)
      // -------------------------------------------------------------
      if (request.method === 'GET' && path === '/admin/pedidos') {
        if (!env.ORDERS_KV) {
          return new Response(JSON.stringify({ success: false, message: 'KV no configurado' }), {
            status: 500,
            headers: noStoreHeaders
          });
        }

        const deletedMap = await getDeletedOrdersMap();
        const list = await env.ORDERS_KV.list({ prefix: 'order:' });
        const orders = [];
        for (const key of list.keys) {
          const itemRaw = await env.ORDERS_KV.get(key.name);
          if (itemRaw) {
            try {
              const ord = JSON.parse(itemRaw);
              if (ord && ord.id) {
                const delTs = deletedMap[String(ord.id)] || deletedMap[String(ord.id).toUpperCase()] || 0;
                const ordTs = Number(ord.updatedAt || ord.createdAt || 0);
                if (delTs && delTs >= ordTs) continue;
                orders.push(ord);
              }
            } catch (_) {}
          }
        }

        // Ordenar por fecha descendente (más nuevos primero)
        orders.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        return new Response(JSON.stringify({
          success: true,
          count: orders.length,
          orders,
          deletedIds: deletedMap
        }), {
          status: 200,
          headers: noStoreHeaders
        });
      }

      // -------------------------------------------------------------
      // 3b. POST /admin/pedidos/save — Crear o Actualizar pedido completo en KV (Admin)
      // -------------------------------------------------------------
      if (request.method === 'POST' && path === '/admin/pedidos/save') {
        const body = await request.json();
        const orderInput = (body && body.order && typeof body.order === 'object') ? body.order : body;
        const orderId = orderInput && orderInput.id ? String(orderInput.id).trim() : '';
        if (!orderId) {
          return new Response(JSON.stringify({ success: false, message: 'Falta order.id' }), {
            status: 400,
            headers: noStoreHeaders
          });
        }
        if (!env.ORDERS_KV) {
          return new Response(JSON.stringify({ success: false, message: 'KV no configurado' }), {
            status: 500,
            headers: noStoreHeaders
          });
        }

        const key = 'order:' + orderId;
        let existing = {};
        try {
          const rawExisting = await env.ORDERS_KV.get(key);
          if (rawExisting) existing = JSON.parse(rawExisting) || {};
        } catch (_) {}

        const now = Date.now();
        const mergedOrder = {
          ...existing,
          ...orderInput,
          id: orderId,
          title: orderInput.title || orderInput.productName || existing.title || 'Pedido',
          productName: orderInput.productName || orderInput.title || existing.productName || 'Pedido',
          amount: Number(orderInput.totalAmount !== undefined ? orderInput.totalAmount : (orderInput.amount !== undefined ? orderInput.amount : (existing.amount || 0))),
          totalAmount: Number(orderInput.totalAmount !== undefined ? orderInput.totalAmount : (orderInput.amount !== undefined ? orderInput.amount : (existing.totalAmount || existing.amount || 0))),
          createdAt: existing.createdAt || (orderInput.creationDate ? Date.parse(orderInput.creationDate) || now : now),
          updatedAt: now
        };

        await env.ORDERS_KV.put(key, JSON.stringify(mergedOrder));

        // Si el ID estaba en la lista de eliminados, limpiarlo porque fue recreado/guardado
        const deletedMap = await getDeletedOrdersMap();
        if (deletedMap[orderId] || deletedMap[orderId.toUpperCase()]) {
          delete deletedMap[orderId];
          delete deletedMap[orderId.toUpperCase()];
          await env.ORDERS_KV.put('orders:deleted', JSON.stringify(deletedMap));
        }

        return new Response(JSON.stringify({ success: true, order: mergedOrder }), {
          status: 200,
          headers: noStoreHeaders
        });
      }

      // -------------------------------------------------------------
      // 4. POST /admin/pedidos/status — Cambiar estado de pedido (Admin, upsert-safe)
      // -------------------------------------------------------------
      if (request.method === 'POST' && path === '/admin/pedidos/status') {
        const body = await request.json();
        const { orderId, newStatus, note, order: fallbackOrder } = body || {};
        if (!orderId || !newStatus) {
          return new Response(JSON.stringify({ success: false, message: 'Faltan campos orderId o newStatus' }), {
            status: 400,
            headers: noStoreHeaders
          });
        }

        if (!env.ORDERS_KV) {
          return new Response(JSON.stringify({ success: false, message: 'KV no configurado' }), {
            status: 500,
            headers: noStoreHeaders
          });
        }

        const cleanId = String(orderId).trim();
        const key = 'order:' + cleanId;
        const currentRaw = await env.ORDERS_KV.get(key);
        let order = null;
        if (currentRaw) {
          order = JSON.parse(currentRaw);
        } else if (fallbackOrder && typeof fallbackOrder === 'object') {
          order = {
            ...fallbackOrder,
            id: cleanId,
            title: fallbackOrder.title || fallbackOrder.productName || 'Pedido',
            amount: Number(fallbackOrder.totalAmount ?? fallbackOrder.amount ?? 0),
            createdAt: fallbackOrder.creationDate ? (Date.parse(fallbackOrder.creationDate) || Date.now()) : Date.now()
          };
        } else {
          return new Response(JSON.stringify({ success: false, message: 'Pedido no existe' }), {
            status: 404,
            headers: noStoreHeaders
          });
        }

        const now = Date.now();
        order.status = newStatus;
        if (newStatus === 'listo' && !order.readyDate) {
          order.readyDate = new Date(now).toISOString();
        }
        if (newStatus === 'entregado' && !order.completedDate) {
          order.completedDate = new Date(now).toISOString();
        }
        order.updatedAt = now;
        if (note) {
          order.notes = order.notes || [];
          order.notes.push({ text: note, at: now });
        }

        await env.ORDERS_KV.put(key, JSON.stringify(order));
        return new Response(JSON.stringify({ success: true, order }), {
          status: 200,
          headers: noStoreHeaders
        });
      }

      // -------------------------------------------------------------
      // 4b. POST /admin/pedidos/delete — Eliminar pedido de KV + registrar tombstone (Admin)
      // -------------------------------------------------------------
      if (request.method === 'POST' && path === '/admin/pedidos/delete') {
        const body = await request.json();
        const rawOrderId = body && body.orderId ? String(body.orderId).trim() : '';
        if (!rawOrderId) {
          return new Response(JSON.stringify({ success: false, message: 'Falta orderId' }), {
            status: 400,
            headers: noStoreHeaders
          });
        }

        let deletedMap = {};
        if (env.ORDERS_KV) {
          await env.ORDERS_KV.delete('order:' + rawOrderId);
          if (rawOrderId.toUpperCase() !== rawOrderId) {
            await env.ORDERS_KV.delete('order:' + rawOrderId.toUpperCase());
          }
          deletedMap = await getDeletedOrdersMap();
          deletedMap[rawOrderId] = Date.now();
          await env.ORDERS_KV.put('orders:deleted', JSON.stringify(deletedMap));
        }

        return new Response(JSON.stringify({ success: true, deleted: rawOrderId, deletedIds: deletedMap }), {
          status: 200,
          headers: noStoreHeaders
        });
      }

      // -------------------------------------------------------------
      // 4b2. GET & POST /admin/users y POST /admin/users/register — Gestión Segura de Usuarios y Permisos RBAC en KV
      // -------------------------------------------------------------
      if (path === '/admin/users') {
        if (request.method === 'GET') {
          if (!env.ORDERS_KV) {
            return new Response(JSON.stringify({ success: false, message: 'KV no configurado' }), { status: 500, headers: noStoreHeaders });
          }
          const rawUsers = await env.ORDERS_KV.get('admin:users');
          const rawPerms = await env.ORDERS_KV.get('admin:role_permissions');
          const users = rawUsers ? JSON.parse(rawUsers) : [];
          const rolePermissions = rawPerms ? JSON.parse(rawPerms) : null;
          return new Response(JSON.stringify({ success: true, users, rolePermissions }), { status: 200, headers: noStoreHeaders });
        }
        if (request.method === 'POST') {
          if (!env.ORDERS_KV) {
            return new Response(JSON.stringify({ success: false, message: 'KV no configurado' }), { status: 500, headers: noStoreHeaders });
          }
          const body = await request.json();
          let savedUsersCount = null;
          let savedPerms = false;

          if (Array.isArray(body.users)) {
            // Deduplicar por email (case-insensitive) y proteger al propietario principal
            const seen = new Map();
            body.users.forEach(u => {
              if (!u || !u.email) return;
              const cleanEmail = String(u.email).trim().toLowerCase();
              const cleanUser = { ...u, email: cleanEmail };
              if (cleanEmail === 'yonatanorellana1990@gmail.com') {
                cleanUser.role = 'superadmin';
                cleanUser.status = 'activo';
              }
              seen.set(cleanEmail, cleanUser);
            });
            const cleanList = Array.from(seen.values());
            await env.ORDERS_KV.put('admin:users', JSON.stringify(cleanList));
            savedUsersCount = cleanList.length;
          }

          if (body.rolePermissions && typeof body.rolePermissions === 'object') {
            await env.ORDERS_KV.put('admin:role_permissions', JSON.stringify(body.rolePermissions));
            savedPerms = true;
          }

          if (savedUsersCount === null && !savedPerms) {
            return new Response(JSON.stringify({ success: false, message: 'Falta array de usuarios o rolePermissions' }), { status: 400, headers: noStoreHeaders });
          }

          return new Response(JSON.stringify({ success: true, count: savedUsersCount, savedPerms }), { status: 200, headers: noStoreHeaders });
        }
      }

      if (path === '/admin/users/register' && request.method === 'POST') {
        if (!env.ORDERS_KV) {
          return new Response(JSON.stringify({ success: false, message: 'KV no configurado' }), { status: 500, headers: noStoreHeaders });
        }
        const body = await request.json();
        const cleanEmail = String(body && body.email || '').trim().toLowerCase();
        if (!cleanEmail) {
          return new Response(JSON.stringify({ success: false, message: 'Falta email' }), { status: 400, headers: noStoreHeaders });
        }

        const rawUsers = await env.ORDERS_KV.get('admin:users');
        const users = rawUsers ? JSON.parse(rawUsers) : [];
        let existing = users.find(u => u && String(u.email || '').trim().toLowerCase() === cleanEmail);
        let changed = false;

        if (!existing) {
          existing = {
            id: 'usr_cli_' + Date.now(),
            nombre: String(body.nombre || 'Cliente').trim().slice(0, 120),
            email: cleanEmail,
            telefono: String(body.telefono || '').trim().slice(0, 40),
            picture: String(body.picture || '').slice(0, 500),
            role: 'cliente',
            clientTier: 'regular',
            status: 'activo',
            provider: 'google',
            totalOrders: 0,
            totalSpent: 0,
            createdAt: new Date().toISOString()
          };
          users.push(existing);
          changed = true;
        } else {
          // NUNCA tocar role, status ni clientTier en auto-registro/login de cliente
          if (body.nombre && (!existing.nombre || existing.nombre === 'Cliente')) {
            existing.nombre = String(body.nombre).trim().slice(0, 120);
            changed = true;
          }
          if (body.picture && existing.picture !== body.picture) {
            existing.picture = String(body.picture).slice(0, 500);
            changed = true;
          }
        }

        if (changed) {
          await env.ORDERS_KV.put('admin:users', JSON.stringify(users));
        }

        return new Response(JSON.stringify({ success: true, user: existing, users }), { status: 200, headers: noStoreHeaders });
      }

      // -------------------------------------------------------------
      // 4b2b. GET /site-footer & POST /admin/site-footer — Pie de Página y Redes en Vivo (KV)
      // -------------------------------------------------------------
      if (path === '/site-footer' && request.method === 'GET') {
        if (!env.ORDERS_KV) {
          return new Response(JSON.stringify({ success: true, footerConfig: null, socialLinks: null, updatedAt: 0 }), { status: 200, headers: noStoreHeaders });
        }
        const raw = await env.ORDERS_KV.get('site:footer');
        const parsed = raw ? JSON.parse(raw) : { footerConfig: null, socialLinks: null, updatedAt: 0 };
        return new Response(JSON.stringify({
          success: true,
          footerConfig: parsed.footerConfig || null,
          socialLinks: parsed.socialLinks || null,
          updatedAt: parsed.updatedAt || 0
        }), { status: 200, headers: noStoreHeaders });
      }

      if (path === '/admin/site-footer' && request.method === 'POST') {
        if (!env.ORDERS_KV) {
          return new Response(JSON.stringify({ success: false, message: 'KV no configurado' }), { status: 500, headers: noStoreHeaders });
        }
        const body = await request.json();
        const existingRaw = await env.ORDERS_KV.get('site:footer');
        const existing = existingRaw ? JSON.parse(existingRaw) : {};
        const now = Date.now();
        const nextPayload = {
          footerConfig: (body && body.footerConfig && typeof body.footerConfig === 'object')
            ? { ...body.footerConfig, updatedAt: now }
            : (existing.footerConfig || null),
          socialLinks: (body && body.socialLinks && typeof body.socialLinks === 'object')
            ? body.socialLinks
            : (existing.socialLinks || null),
          updatedAt: now
        };
        await env.ORDERS_KV.put('site:footer', JSON.stringify(nextPayload));
        return new Response(JSON.stringify({ success: true, ...nextPayload }), { status: 200, headers: noStoreHeaders });
      }

      // -------------------------------------------------------------
      // 4b3. GET & POST /precios-nube y /admin/precios-nube — Sincronización en Vivo de Precios y Borrados
      // -------------------------------------------------------------
      if (path === '/precios-nube' || path === '/api/precios-nube') {
        if (!env.ORDERS_KV) {
          return new Response(JSON.stringify({ success: true, updatedAt: 0, products: {}, deletedProducts: {}, workshop: null }), {
            status: 200,
            headers: noStoreHeaders
          });
        }

        const rawPrices = await env.ORDERS_KV.get('prices:live_delta');
        const rawWorkshop = await env.ORDERS_KV.get('workshop:costs');
        const priceData = rawPrices ? JSON.parse(rawPrices) : { updatedAt: 0, products: {}, deletedProducts: {} };
        const workshopData = rawWorkshop ? JSON.parse(rawWorkshop) : null;

        // Sanitización de seguridad: filtrar únicamente cost_price para visitantes públicos
        // conservando price, showPrice, visible, hidden, updatedAt y deletedProducts
        const authHeader = request.headers.get('Authorization') || '';
        const isAdmin = authHeader.includes('Bearer ') || url.searchParams.get('admin') === 'true';
        const bypassCache = isAdmin || url.searchParams.has('t') || url.searchParams.has('nocache');

        let cleanProducts = priceData.products || {};
        if (!isAdmin) {
          cleanProducts = {};
          for (const [pid, pVal] of Object.entries(priceData.products || {})) {
            if (!pVal) continue;
            const pCopy = {};
            if (pVal.price !== undefined) pCopy.price = pVal.price;
            if (pVal.showPrice !== undefined) pCopy.showPrice = pVal.showPrice;
            if (pVal.visible !== undefined) pCopy.visible = pVal.visible;
            if (pVal.hasRootPrice !== undefined) pCopy.hasRootPrice = pVal.hasRootPrice;
            if (pVal.updatedAt !== undefined) pCopy.updatedAt = pVal.updatedAt;
            if (pVal.variants && typeof pVal.variants === 'object') {
              pCopy.variants = {};
              for (const [vName, vVal] of Object.entries(pVal.variants)) {
                if (!vVal) continue;
                const vClean = {};
                if (vVal.price !== undefined) vClean.price = vVal.price;
                if (vVal.showPrice !== undefined) vClean.showPrice = vVal.showPrice;
                if (vVal.hidden !== undefined) vClean.hidden = vVal.hidden;
                pCopy.variants[vName] = vClean;
              }
            }
            cleanProducts[pid] = pCopy;
          }
        }

        return new Response(JSON.stringify({
          success: true,
          updatedAt: priceData.updatedAt || 0,
          updatedBy: isAdmin ? priceData.updatedBy : undefined,
          products: cleanProducts,
          deletedProducts: priceData.deletedProducts || {},
          workshop: workshopData
        }), {
          status: 200,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
            'Cache-Control': bypassCache ? 'no-store, no-cache, must-revalidate' : 'public, max-age=5, s-maxage=10'
          }
        });
      }

      if (path === '/admin/precios-nube' || path === '/api/admin/precios-nube') {
        if (request.method === 'POST') {
          if (!env.ORDERS_KV) {
            return new Response(JSON.stringify({ success: false, message: 'KV no configurado' }), { status: 500, headers: noStoreHeaders });
          }
          const body = await request.json();
          if (!body || typeof body !== 'object') {
            return new Response(JSON.stringify({ success: false, message: 'Payload inválido' }), { status: 400, headers: noStoreHeaders });
          }

          const existingRaw = await env.ORDERS_KV.get('prices:live_delta');
          const existing = existingRaw ? JSON.parse(existingRaw) : { updatedAt: 0, products: {}, deletedProducts: {} };
          const prevTopTs = Number(existing.updatedAt) || 0;
          const now = Date.now();

          // Preservar timestamp anterior en entradas legacy sin updatedAt propio
          const mergedProducts = {};
          for (const [k, v] of Object.entries(existing.products || {})) {
            if (v && typeof v === 'object') {
              mergedProducts[k] = v.updatedAt ? v : { ...v, updatedAt: prevTopTs };
            }
          }
          const mergedDeleted = { ...(existing.deletedProducts || {}) };

          // 1. Mergear productos actualizados (con timestamp individual)
          if (body.products && typeof body.products === 'object') {
            for (const [rawPid, pDelta] of Object.entries(body.products)) {
              const pid = String(rawPid).trim();
              if (!pid || !pDelta) continue;
              const prev = mergedProducts[pid] || {};
              const nextVariants = pDelta.replaceVariants
                ? (pDelta.variants || {})
                : { ...(prev.variants || {}), ...(pDelta.variants || {}) };

              mergedProducts[pid] = {
                ...prev,
                ...pDelta,
                variants: nextVariants,
                updatedAt: Number(pDelta.updatedAt) || now
              };
              delete mergedProducts[pid].replaceVariants;
              // Si se actualiza un producto, quitarlo de eliminados
              delete mergedDeleted[pid];
            }
          }

          // 2. Registrar productos eliminados (tombstones) y borrar sus deltas de precio
          if (Array.isArray(body.deletedProducts)) {
            body.deletedProducts.forEach(id => {
              const pid = String(id || '').trim();
              if (pid) {
                mergedDeleted[pid] = now;
                delete mergedProducts[pid];
              }
            });
          } else if (body.deletedProducts && typeof body.deletedProducts === 'object') {
            for (const [rawPid, ts] of Object.entries(body.deletedProducts)) {
              const pid = String(rawPid).trim();
              if (pid && ts) {
                mergedDeleted[pid] = Number(ts) || now;
                delete mergedProducts[pid];
              }
            }
          }

          // 3. Restaurar productos si se vuelven a crear con el mismo ID
          if (Array.isArray(body.restoreProductIds)) {
            body.restoreProductIds.forEach(id => {
              const pid = String(id || '').trim();
              if (pid) delete mergedDeleted[pid];
            });
          }

          // 4. Limpiar deltas específicos si se solicita
          if (Array.isArray(body.clearProductIds)) {
            body.clearProductIds.forEach(id => {
              const pid = String(id || '').trim();
              if (pid) delete mergedProducts[pid];
            });
          }

          const payload = {
            updatedAt: now,
            updatedBy: String(body.updatedBy || 'admin').slice(0, 100),
            products: mergedProducts,
            deletedProducts: mergedDeleted
          };

          await env.ORDERS_KV.put('prices:live_delta', JSON.stringify(payload));

          if (body.workshop && typeof body.workshop === 'object') {
            await env.ORDERS_KV.put('workshop:costs', JSON.stringify({
              updatedAt: now,
              ...body.workshop
            }));
          }

          return new Response(JSON.stringify({
            success: true,
            count: Object.keys(mergedProducts).length,
            deletedCount: Object.keys(mergedDeleted).length,
            updatedAt: payload.updatedAt
          }), {
            status: 200,
            headers: noStoreHeaders
          });
        }
      }

      if (path === '/admin/costos-taller' && request.method === 'POST') {
        if (!env.ORDERS_KV) {
          return new Response(JSON.stringify({ success: false, message: 'KV no configurado' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        const body = await request.json();
        const payload = {
          updatedAt: Date.now(),
          ...(body || {})
        };
        await env.ORDERS_KV.put('workshop:costs', JSON.stringify(payload));
        return new Response(JSON.stringify({ success: true, workshop: payload }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      // -------------------------------------------------------------
      // 4c. POST /pedidos/transferencia — Registrar pedido por Transferencia Bancaria
      // -------------------------------------------------------------
      if (request.method === 'POST' && (path === '/pedidos/transferencia' || path === '/api/pedidos/transferencia')) {
        const body = await request.json();
        const amount = Math.round(Number(body.amount) || 0);
        const title = String(body.title || 'Pedido por Transferencia - La Tarima').substring(0, 250);
        const externalRef = body.externalReference || ('LT-' + Date.now().toString().slice(-6));

        const orderRecord = {
          id: externalRef,
          title: title,
          amount: amount,
          productId: body.productId || '',
          shortCode: body.shortCode || '',
          image: body.image || '',
          selectedFinish: body.selectedFinish || '',
          selectedMeasure: body.selectedMeasure || '',
          description: body.description || '',
          clientName: body.payerName || body.clientName || 'Cliente',
          clientPhone: body.payerPhone || body.clientPhone || '',
          clientEmail: body.payerEmail || body.clientEmail || '',
          shippingAddress: body.shippingAddress || '',
          shippingMethod: body.shippingMethod || 'retira',
          freeShipping: !!body.freeShipping,
          shippingCost: body.freeShipping ? 0 : (Number(body.shippingCost) || 0),
          shippingLabel: body.freeShipping ? 'Envío Bonificado' : (body.shippingLabel || ''),
          status: 'pendiente_de_confirmacion',
          paymentStatus: 'pendiente',
          paymentMethod: 'transferencia',
          transferAccount: body.transferAccount || 'general',
          userNotes: body.userNotes || '',
          cartItems: body.cartItems || [],
          priceBreakdown: (body.priceBreakdown && typeof body.priceBreakdown === 'object') ? body.priceBreakdown : null,
          createdAt: Date.now(),
          updatedAt: Date.now()
        };

        if (env.ORDERS_KV) {
          try {
            await env.ORDERS_KV.put('order:' + externalRef, JSON.stringify(orderRecord));
          } catch (kvErr) {
            console.error('Error guardando pedido de transferencia en KV:', kvErr);
          }
        }

        return new Response(JSON.stringify({
          success: true,
          id: externalRef,
          order: orderRecord
        }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      // -------------------------------------------------------------
      // 5. POST /webhook — Webhook de Mercado Pago (IPN)
      // -------------------------------------------------------------
      if (request.method === 'POST' && (path === '/webhook' || path === '/api/mercadopago/webhook')) {
        let topic = url.searchParams.get('topic') || url.searchParams.get('type');
        let paymentId = url.searchParams.get('data.id') || url.searchParams.get('id');

        try {
          const hookBody = await request.json();
          if (hookBody) {
            topic = topic || hookBody.type || hookBody.topic;
            paymentId = paymentId || (hookBody.data && hookBody.data.id) || hookBody.id;
          }
        } catch (_) {}

        if ((topic === 'payment' || topic === 'merchant_order') && paymentId && env.MP_ACCESS_TOKEN && env.ORDERS_KV) {
          try {
            const mpPaymentRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
              headers: { 'Authorization': `Bearer ${env.MP_ACCESS_TOKEN}` }
            });
            if (mpPaymentRes.ok) {
              const payData = await mpPaymentRes.json();
              const extRef = payData.external_reference;
              if (extRef) {
                const orderKey = 'order:' + extRef;
                const existingRaw = await env.ORDERS_KV.get(orderKey);
                if (existingRaw) {
                  const existingOrder = JSON.parse(existingRaw);
                  existingOrder.paymentStatus = payData.status; // approved, rejected, in_process
                  existingOrder.paymentId = payData.id;
                  if (payData.status === 'approved') {
                    existingOrder.status = 'pago_confirmado';
                  }
                  existingOrder.updatedAt = Date.now();
                  await env.ORDERS_KV.put(orderKey, JSON.stringify(existingOrder));
                }
              }
            }
          } catch (e) {
            console.error('Error procesando webhook de MP:', e);
          }
        }

        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      // -------------------------------------------------------------
      // 6. POST / (o /crear-pago) — Crear Preferencia de Mercado Pago + Guardar en KV
      // -------------------------------------------------------------
      if (request.method === 'POST' && !path.startsWith('/reviews') && !path.startsWith('/admin/reviews')) {
        const body = await request.json();
        const secretToken = env.MP_ACCESS_TOKEN;

        if (!secretToken) {
          return new Response(JSON.stringify({
            success: false,
            message: 'Falta configurar la variable secreta MP_ACCESS_TOKEN en Cloudflare Workers.'
          }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }

        const title = String(body.title || 'Pedido La Tarima Carpintería').substring(0, 250);
        const amount = Math.round(Number(body.amount) || 0);
        if (amount <= 0) {
          return new Response(JSON.stringify({
            success: false,
            message: 'El monto a cobrar debe ser mayor a $0.'
          }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }

        const maxInstallments = parseInt(body.maxInstallments, 10) || 12;
        const rawOriginUrl = body.originUrl || 'https://latarimadecoracion.github.io';
        const isPublicHttpsOrigin = /^https:\/\//i.test(rawOriginUrl) && !/localhost|127\.0\.0\.1|192\.168\./i.test(rawOriginUrl);
        const safeBackOrigin = isPublicHttpsOrigin ? rawOriginUrl : 'https://latarimadecoracion.github.io';
        
        // Código de seguimiento único #LT-XXXXX
        const externalRef = body.externalReference || ('LT-' + Date.now().toString().slice(-6));

        // URL base de este mismo worker para el webhook automático
        const workerOrigin = `${url.protocol}//${url.host}`;
        const notificationUrl = `${workerOrigin}/webhook`;

        const preferencePayload = {
          items: [
            {
              id: String(body.itemId || 'pedido-latarima'),
              title: title,
              description: String(body.description || title).substring(0, 250),
              quantity: 1,
              currency_id: 'ARS',
              unit_price: amount
            }
          ],
          payer: {
            name: body.payerName || '',
            email: body.payerEmail || 'comprador@latarima.com.ar',
            phone: {
              number: body.payerPhone || ''
            }
          },
          payment_methods: {
            installments: maxInstallments
          },
          back_urls: {
            success: `${safeBackOrigin}/?mp_status=approved&ref=${encodeURIComponent(externalRef)}`,
            failure: `${safeBackOrigin}/?mp_status=failure&ref=${encodeURIComponent(externalRef)}`,
            pending: `${safeBackOrigin}/?mp_status=pending&ref=${encodeURIComponent(externalRef)}`
          },
          auto_return: 'approved',
          notification_url: notificationUrl,
          external_reference: externalRef,
          statement_descriptor: 'LA TARIMA'
        };

        const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${secretToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(preferencePayload)
        });

        const mpData = await mpRes.json();

        if (!mpRes.ok || (!mpData.init_point && !mpData.sandbox_init_point)) {
          return new Response(JSON.stringify({
            success: false,
            message: mpData.message || 'Mercado Pago rechazó la creación del link.',
            details: mpData
          }), {
            status: mpRes.status || 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }

        const checkoutUrl = (body.mode === 'sandbox' && mpData.sandbox_init_point)
          ? mpData.sandbox_init_point
          : mpData.init_point;

        // Guardar pedido inicial en base de datos KV (si está conectada)
        if (env.ORDERS_KV) {
          const orderRecord = {
            id: externalRef,
            title: title,
            amount: amount,
            productId: body.productId || '',
            shortCode: body.shortCode || '',
            image: body.image || '',
            selectedFinish: body.selectedFinish || '',
            selectedMeasure: body.selectedMeasure || '',
            clientName: body.payerName || 'Cliente',
            clientPhone: body.payerPhone || '',
            clientEmail: body.payerEmail || '',
            status: 'pendiente_de_pago',
            paymentStatus: 'pending',
            preferenceId: mpData.id,
            paymentMethod: body.paymentMethod || 'mercadopago',
            cartItems: body.cartItems || [],
            createdAt: Date.now(),
            updatedAt: Date.now()
          };
          try {
            await env.ORDERS_KV.put('order:' + externalRef, JSON.stringify(orderRecord));
          } catch (kvErr) {
            console.error('Error guardando en KV:', kvErr);
          }
        }

        return new Response(JSON.stringify({
          success: true,
          id: mpData.id,
          init_point: checkoutUrl,
          sandbox_init_point: mpData.sandbox_init_point,
          external_reference: externalRef
        }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      // -------------------------------------------------------------
      // SISTEMA DE OPINIONES Y RESEÑAS DE PRODUCTOS (5 ESTRELLAS + MODERACIÓN)
      // -------------------------------------------------------------
      if (path === '/reviews' || path.startsWith('/reviews/') || path.startsWith('/admin/reviews')) {
        const reviewsNoStoreHeaders = {
          ...corsHeaders,
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
          'Pragma': 'no-cache'
        };

        if (!env.ORDERS_KV) {
          return new Response(JSON.stringify({ success: false, message: 'KV no configurado' }), {
            status: 500,
            headers: reviewsNoStoreHeaders
          });
        }

        const REVIEWS_KV_KEY = 'reviews:all';

        const loadAllReviews = async () => {
          const raw = await env.ORDERS_KV.get(REVIEWS_KV_KEY);
          if (!raw) return [];
          try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
          } catch (_) {
            return [];
          }
        };

        const saveAllReviews = async (list) => {
          await env.ORDERS_KV.put(REVIEWS_KV_KEY, JSON.stringify(list));
        };

        const verifyAdminByEmail = async (rawEmail) => {
          const clean = String(rawEmail || '').trim().toLowerCase();
          if (!clean) return null;
          if (clean === 'yonatanorellana1990@gmail.com') {
            return { email: clean, role: 'superadmin' };
          }
          try {
            const rawUsers = await env.ORDERS_KV.get('admin:users');
            const users = rawUsers ? JSON.parse(rawUsers) : [];
            const found = users.find(u =>
              u &&
              String(u.email || '').trim().toLowerCase() === clean &&
              (u.role === 'superadmin' || u.role === 'colaborador') &&
              u.status !== 'suspendido'
            );
            return found ? { email: clean, role: found.role, nombre: found.nombre || '' } : null;
          } catch (_) {
            return null;
          }
        };

        const parseOptionalStars = (v) => {
          if (v === null || v === undefined || v === '') return null;
          const n = Math.round(Number(v));
          return (Number.isFinite(n) && n >= 1 && n <= 5) ? n : null;
        };

        const getMissingReviewFields = (r) => {
          const missing = [];
          if (!parseOptionalStars(r && r.rating)) missing.push('rating');
          if (!parseOptionalStars(r && r.serviceRating)) missing.push('serviceRating');
          if (!parseOptionalStars(r && r.storeRating)) missing.push('storeRating');
          if (!String((r && r.comment) || '').trim()) missing.push('comment');
          return missing;
        };

        // Sanitizador estricto para vista pública: NUNCA expone autor, email, foto ni plataforma de origen
        const toPublicReview = (r) => ({
          id: r.id,
          rating: parseOptionalStars(r.rating),
          serviceRating: parseOptionalStars(r.serviceRating),
          storeRating: parseOptionalStars(r.storeRating),
          comment: String(r.comment || ''),
          createdAt: Number(r.createdAt) || Date.now(),
          reply: (r.reply && r.reply.text) ? {
            text: String(r.reply.text),
            repliedAt: Number(r.reply.repliedAt) || Number(r.updatedAt) || Date.now()
          } : null
        });

        // Helper: verificar elegibilidad (1 reseña por compra entregada + campos faltantes completables de un solo uso)
        const checkPurchaseEligibility = async (cleanEmail, targetProductId, allReviews) => {
          const deletedMap = await getDeletedOrdersMap();
          const list = await env.ORDERS_KV.list({ prefix: 'order:' });
          const deliveredOrderIds = [];
          let foundUndeliveredOrderId = null;

          for (const key of list.keys) {
            const rawOrd = await env.ORDERS_KV.get(key.name);
            if (!rawOrd) continue;
            try {
              const ord = JSON.parse(rawOrd);
              if (!ord || !ord.id) continue;
              const delTs = deletedMap[String(ord.id)] || deletedMap[String(ord.id).toUpperCase()] || 0;
              const ordTs = Number(ord.updatedAt || ord.createdAt || 0);
              if (delTs && delTs >= ordTs) continue;

              const ordEmail = String(ord.clientEmail || '').trim().toLowerCase();
              if (ordEmail !== cleanEmail) continue;

              // Verificar si el pedido contiene el producto (compra directa, producto asociado de pedido personalizado o carrito)
              let matchesProduct =
                String(ord.productId || '').trim() === targetProductId ||
                String(ord.associatedProductId || '').trim() === targetProductId;
              if (!matchesProduct && Array.isArray(ord.cartItems)) {
                matchesProduct = ord.cartItems.some(item => {
                  if (!item) return false;
                  const itemPid = String(item.productId || item.id || '').trim();
                  return itemPid === targetProductId;
                });
              }
              if (!matchesProduct) continue;

              const st = String(ord.status || '').toLowerCase();
              if (st.includes('entregado') || st.includes('completado')) {
                deliveredOrderIds.push(String(ord.id));
              } else if (!foundUndeliveredOrderId) {
                foundUndeliveredOrderId = String(ord.id);
              }
            } catch (_) {}
          }

          if (deliveredOrderIds.length > 0) {
            const userProductReviews = (Array.isArray(allReviews) ? allReviews : []).filter(r =>
              r &&
              String(r.productId) === targetProductId &&
              String(r.authorEmail || '').toLowerCase() === cleanEmail &&
              r.status !== 'rejected'
            );
            const usedOrderIds = new Set(
              userProductReviews.map(r => String(r.verifiedOrderId || '').trim()).filter(Boolean)
            );
            const unusedOrderId = deliveredOrderIds.find(oid => !usedOrderIds.has(oid));

            if (unusedOrderId && userProductReviews.length < deliveredOrderIds.length) {
              return {
                eligible: true,
                mode: 'new',
                reason: 'delivered_purchase',
                orderId: unusedOrderId,
                reviewId: null,
                missingFields: ['rating', 'serviceRating', 'storeRating', 'comment'],
                existingValues: { rating: null, serviceRating: null, storeRating: null, hasComment: false },
                remaining: deliveredOrderIds.length - userProductReviews.length
              };
            }

            // Si ya inició reseña(s) para sus compras pero dejó campos sin calificar, permitir completarlos (un solo uso por campo)
            const partialReview = userProductReviews.find(r => getMissingReviewFields(r).length > 0);
            if (partialReview) {
              return {
                eligible: true,
                mode: 'complete',
                reason: 'can_complete_fields',
                orderId: partialReview.verifiedOrderId || null,
                reviewId: partialReview.id,
                missingFields: getMissingReviewFields(partialReview),
                existingValues: {
                  rating: parseOptionalStars(partialReview.rating),
                  serviceRating: parseOptionalStars(partialReview.serviceRating),
                  storeRating: parseOptionalStars(partialReview.storeRating),
                  hasComment: !!String(partialReview.comment || '').trim()
                },
                remaining: 0
              };
            }

            return { eligible: false, mode: 'none', reason: 'already_reviewed', orderId: null };
          }

          if (foundUndeliveredOrderId) {
            return { eligible: false, mode: 'none', reason: 'order_not_delivered', orderId: foundUndeliveredOrderId };
          }
          return { eligible: false, mode: 'none', reason: 'not_purchased', orderId: null };
        };

        // 1b) GET /reviews/can-review?productId=XXX&email=YYY — Verificar si el usuario puede opinar o completar campos faltantes
        if (request.method === 'GET' && path === '/reviews/can-review') {
          const productId = String(url.searchParams.get('productId') || '').trim();
          const email = String(url.searchParams.get('email') || '').trim().toLowerCase();
          if (!productId || !email) {
            return new Response(JSON.stringify({ success: false, canReview: false, reason: 'missing_params' }), {
              status: 400,
              headers: reviewsNoStoreHeaders
            });
          }

          const adminCheck = await verifyAdminByEmail(email);
          if (adminCheck) {
            return new Response(JSON.stringify({
              success: true,
              canReview: true,
              isAdmin: true,
              mode: 'admin',
              reason: 'admin',
              missingFields: ['rating', 'serviceRating', 'storeRating', 'comment']
            }), {
              status: 200,
              headers: reviewsNoStoreHeaders
            });
          }

          const all = await loadAllReviews();
          const check = await checkPurchaseEligibility(email, productId, all);
          return new Response(JSON.stringify({
            success: true,
            canReview: check.eligible,
            mode: check.mode || 'none',
            reason: check.reason,
            orderId: check.orderId,
            reviewId: check.reviewId || null,
            missingFields: check.missingFields || [],
            existingValues: check.existingValues || null,
            remaining: check.remaining || 0
          }), {
            status: 200,
            headers: reviewsNoStoreHeaders
          });
        }

        // 1) GET /reviews?productId=XXX — Opiniones públicas aprobadas (estrellas del producto separadas de Atención/Tienda)
        if (request.method === 'GET' && path === '/reviews') {
          const productId = String(url.searchParams.get('productId') || '').trim();
          const all = await loadAllReviews();

          if (!productId) {
            // Resumen compacto por producto (solo aprobadas y SOLO estrellas de producto)
            const summary = {};
            for (const r of all) {
              if (!r || r.status !== 'approved' || !r.productId) continue;
              const pRating = parseOptionalStars(r.rating);
              if (!pRating) continue;
              const pid = String(r.productId);
              if (!summary[pid]) summary[pid] = { count: 0, sum: 0 };
              summary[pid].count += 1;
              summary[pid].sum += pRating;
            }
            const out = {};
            for (const [pid, s] of Object.entries(summary)) {
              out[pid] = {
                count: s.count,
                average: s.count > 0 ? Math.round((s.sum / s.count) * 10) / 10 : 0
              };
            }
            return new Response(JSON.stringify({ success: true, summary: out }), {
              status: 200,
              headers: reviewsNoStoreHeaders
            });
          }

          const approved = all
            .filter(r => r && String(r.productId) === productId && r.status === 'approved')
            .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));

          const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
          let prodSum = 0;
          let prodCount = 0;
          let serviceSum = 0;
          let serviceCount = 0;
          let storeSum = 0;
          let storeCount = 0;

          for (const r of approved) {
            const st = parseOptionalStars(r.rating);
            if (st) {
              distribution[st] = (distribution[st] || 0) + 1;
              prodSum += st;
              prodCount += 1;
            }
            const srv = parseOptionalStars(r.serviceRating);
            if (srv) {
              serviceSum += srv;
              serviceCount += 1;
            }
            const str = parseOptionalStars(r.storeRating);
            if (str) {
              storeSum += str;
              storeCount += 1;
            }
          }

          const total = prodCount;
          const average = prodCount > 0 ? Math.round((prodSum / prodCount) * 10) / 10 : 0;
          const serviceAverage = serviceCount > 0 ? Math.round((serviceSum / serviceCount) * 10) / 10 : 0;
          const storeAverage = storeCount > 0 ? Math.round((storeSum / storeCount) * 10) / 10 : 0;

          return new Response(JSON.stringify({
            success: true,
            productId,
            total,
            average,
            distribution,
            serviceAverage,
            serviceCount,
            storeAverage,
            storeCount,
            reviews: approved.map(toPublicReview)
          }), {
            status: 200,
            headers: reviewsNoStoreHeaders
          });
        }

        // 2) POST /reviews — Cliente envía calificación nueva o completa campos faltantes (un solo uso por campo, entra en 'pending')
        if (request.method === 'POST' && path === '/reviews') {
          const body = await request.json();
          const productId = String(body && body.productId || '').trim();
          const productTitle = String(body && body.productTitle || '').trim().slice(0, 180);
          const rating = parseOptionalStars(body && body.rating);
          const serviceRating = parseOptionalStars(body && body.serviceRating);
          const storeRating = parseOptionalStars(body && body.storeRating);
          const comment = String(body && body.comment || '').trim();
          const authorEmail = String(body && body.authorEmail || '').trim().toLowerCase();
          const authorName = String(body && body.authorName || '').trim().slice(0, 120);
          const authorUid = String(body && body.authorUid || '').trim().slice(0, 128);
          const authorPicture = String(body && body.authorPicture || '').trim().slice(0, 400);

          if (!productId) {
            return new Response(JSON.stringify({ success: false, message: 'Falta el ID del producto.' }), { status: 400, headers: reviewsNoStoreHeaders });
          }
          if (!authorEmail || !authorEmail.includes('@')) {
            return new Response(JSON.stringify({ success: false, message: 'Debés iniciar sesión con tu cuenta de Google para opinar.' }), { status: 401, headers: reviewsNoStoreHeaders });
          }
          if (comment.length > 1000) {
            return new Response(JSON.stringify({ success: false, message: 'El comentario no puede superar los 1000 caracteres.' }), { status: 400, headers: reviewsNoStoreHeaders });
          }
          if (!rating && !serviceRating && !storeRating && !comment) {
            return new Response(JSON.stringify({ success: false, message: 'Calificá con al menos una estrella o escribí un comentario.' }), { status: 400, headers: reviewsNoStoreHeaders });
          }

          const all = await loadAllReviews();
          const adminCheck = await verifyAdminByEmail(authorEmail);
          let verifiedOrderId = null;

          // Clientes comunes: 1 reseña por compra entregada + completado de campos faltantes (un solo uso)
          if (!adminCheck) {
            const purchaseCheck = await checkPurchaseEligibility(authorEmail, productId, all);
            if (!purchaseCheck.eligible) {
              let errMsg = 'Solo los clientes que compraron este producto por la web y recibieron su pedido pueden dejar una opinión.';
              let statusCode = 403;
              if (purchaseCheck.reason === 'already_reviewed') {
                errMsg = 'Ya completaste toda tu calificación para tus compras entregadas de este producto. ¡Gracias por participar!';
                statusCode = 409;
              } else if (purchaseCheck.reason === 'order_not_delivered') {
                errMsg = 'Tu pedido de este producto todavía no figura como Entregado. Vas a poder opinar apenas lo recibas.';
              }
              return new Response(JSON.stringify({
                success: false,
                reason: purchaseCheck.reason,
                message: errMsg
              }), { status: statusCode, headers: reviewsNoStoreHeaders });
            }

            // Modo completar campos faltantes en una reseña ya iniciada (estrictamente 1 solo uso por campo)
            if (purchaseCheck.mode === 'complete' && purchaseCheck.reviewId) {
              const idx = all.findIndex(r => r && r.id === purchaseCheck.reviewId);
              if (idx === -1) {
                return new Response(JSON.stringify({ success: false, message: 'No se encontró tu calificación previa.' }), { status: 404, headers: reviewsNoStoreHeaders });
              }
              const target = all[idx];
              let updatedAny = false;

              if (!parseOptionalStars(target.rating) && rating) {
                target.rating = rating;
                updatedAny = true;
              }
              if (!parseOptionalStars(target.serviceRating) && serviceRating) {
                target.serviceRating = serviceRating;
                updatedAny = true;
              }
              if (!parseOptionalStars(target.storeRating) && storeRating) {
                target.storeRating = storeRating;
                updatedAny = true;
              }
              if (!String(target.comment || '').trim() && comment) {
                target.comment = comment;
                updatedAny = true;
              }

              if (!updatedAny) {
                return new Response(JSON.stringify({
                  success: false,
                  message: 'Seleccioná al menos un campo pendiente para completar (los campos ya enviados no se pueden modificar).'
                }), { status: 400, headers: reviewsNoStoreHeaders });
              }

              target.status = 'pending';
              target.updatedAt = Date.now();
              all[idx] = target;
              await saveAllReviews(all);

              return new Response(JSON.stringify({
                success: true,
                id: target.id,
                status: 'pending',
                missingFields: getMissingReviewFields(target),
                message: '¡Gracias! Se guardaron los campos completados y quedaron pendientes de revisión.'
              }), { status: 200, headers: reviewsNoStoreHeaders });
            }

            verifiedOrderId = purchaseCheck.orderId;
          }

          const now = Date.now();
          const newReview = {
            id: 'rev_' + now + '_' + Math.random().toString(36).slice(2, 7),
            productId,
            productTitle,
            rating,
            serviceRating,
            storeRating,
            comment,
            status: 'pending',
            authorName: authorName || 'Usuario Google',
            authorEmail,
            authorUid,
            authorPicture,
            verifiedOrderId,
            isAdminCreated: false,
            internalSource: verifiedOrderId ? ('Compra verificada #' + verifiedOrderId) : 'Web (Google)',
            reply: null,
            createdAt: now,
            updatedAt: now
          };

          all.unshift(newReview);
          await saveAllReviews(all);

          return new Response(JSON.stringify({
            success: true,
            id: newReview.id,
            status: 'pending',
            missingFields: getMissingReviewFields(newReview),
            message: '¡Gracias por tu calificación! Será publicada una vez que sea revisada.'
          }), { status: 200, headers: reviewsNoStoreHeaders });
        }

        // Rutas protegidas de administración (/admin/reviews*)
        const adminEmailHeader = request.headers.get('X-Admin-Email') || url.searchParams.get('adminEmail') || '';
        const verifiedAdmin = await verifyAdminByEmail(adminEmailHeader);
        if (!verifiedAdmin) {
          return new Response(JSON.stringify({ success: false, message: 'No autorizado (solo administradores).' }), {
            status: 403,
            headers: reviewsNoStoreHeaders
          });
        }

        // 3) GET /admin/reviews — Listado completo para moderación (con datos de cuenta Google)
        if (request.method === 'GET' && path === '/admin/reviews') {
          const all = await loadAllReviews();
          all.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));

          const counts = { total: all.length, pending: 0, approved: 0, rejected: 0 };
          for (const r of all) {
            if (r && r.status === 'pending') counts.pending++;
            else if (r && r.status === 'approved') counts.approved++;
            else if (r && r.status === 'rejected') counts.rejected++;
          }

          return new Response(JSON.stringify({
            success: true,
            counts,
            reviews: all
          }), { status: 200, headers: reviewsNoStoreHeaders });
        }

        // 4) POST /admin/reviews/create — Admin crea opiniones ilimitadas (aprobadas al instante, comentario opcional)
        if (request.method === 'POST' && path === '/admin/reviews/create') {
          const body = await request.json();
          const productId = String(body && body.productId || '').trim();
          const productTitle = String(body && body.productTitle || '').trim().slice(0, 180);
          const rating = parseOptionalStars(body && body.rating);
          const serviceRating = parseOptionalStars(body && body.serviceRating);
          const storeRating = parseOptionalStars(body && body.storeRating);
          const comment = String(body && body.comment || '').trim();
          const internalSource = String(body && body.internalSource || 'Cargado por Admin').trim().slice(0, 80);
          const replyText = String(body && body.replyText || '').trim().slice(0, 1000);
          const customCreatedAt = body && body.createdAt ? Number(body.createdAt) : Date.now();

          if (!productId) {
            return new Response(JSON.stringify({ success: false, message: 'Seleccioná un producto.' }), { status: 400, headers: reviewsNoStoreHeaders });
          }
          if (!rating && !serviceRating && !storeRating) {
            return new Response(JSON.stringify({ success: false, message: 'Elegí al menos una calificación de 1 a 5 estrellas.' }), { status: 400, headers: reviewsNoStoreHeaders });
          }
          if (comment.length > 1000) {
            return new Response(JSON.stringify({ success: false, message: 'El comentario no puede superar los 1000 caracteres.' }), { status: 400, headers: reviewsNoStoreHeaders });
          }

          const all = await loadAllReviews();
          const now = Date.now();
          const safeCreatedAt = (Number.isFinite(customCreatedAt) && customCreatedAt > 0) ? customCreatedAt : now;

          const newReview = {
            id: 'rev_' + now + '_' + Math.random().toString(36).slice(2, 7),
            productId,
            productTitle,
            rating,
            serviceRating,
            storeRating,
            comment,
            status: 'approved',
            authorName: verifiedAdmin.nombre || 'Administrador',
            authorEmail: verifiedAdmin.email,
            authorUid: '',
            authorPicture: '',
            isAdminCreated: true,
            createdByAdminEmail: verifiedAdmin.email,
            internalSource,
            reply: replyText ? {
              text: replyText,
              repliedAt: now,
              repliedBy: verifiedAdmin.email
            } : null,
            createdAt: safeCreatedAt,
            updatedAt: now,
            moderatedBy: verifiedAdmin.email,
            moderatedAt: now
          };

          all.unshift(newReview);
          await saveAllReviews(all);

          return new Response(JSON.stringify({
            success: true,
            review: newReview,
            message: 'Opinión publicada correctamente.'
          }), { status: 200, headers: reviewsNoStoreHeaders });
        }

        // 5) POST /admin/reviews/moderate — Aprobar, rechazar, editar o responder como La Tarima
        if (request.method === 'POST' && path === '/admin/reviews/moderate') {
          const body = await request.json();
          const id = String(body && body.id || '').trim();
          if (!id) {
            return new Response(JSON.stringify({ success: false, message: 'Falta ID de la opinión.' }), { status: 400, headers: reviewsNoStoreHeaders });
          }

          const all = await loadAllReviews();
          const idx = all.findIndex(r => r && r.id === id);
          if (idx === -1) {
            return new Response(JSON.stringify({ success: false, message: 'Opinión no encontrada.' }), { status: 404, headers: reviewsNoStoreHeaders });
          }

          const target = all[idx];
          const now = Date.now();

          if (body.status && ['pending', 'approved', 'rejected'].includes(body.status)) {
            target.status = body.status;
            target.moderatedBy = verifiedAdmin.email;
            target.moderatedAt = now;
          }
          if (typeof body.rating !== 'undefined') {
            const rNum = Math.round(Number(body.rating));
            if (rNum >= 1 && rNum <= 5) target.rating = rNum;
          }
          if (typeof body.comment === 'string' && body.comment.trim().length >= 3) {
            target.comment = body.comment.trim().slice(0, 1000);
          }
          if (typeof body.internalSource === 'string') {
            target.internalSource = body.internalSource.trim().slice(0, 80);
          }
          if (body.createdAt && Number.isFinite(Number(body.createdAt))) {
            target.createdAt = Number(body.createdAt);
          }
          if (typeof body.replyText === 'string') {
            const cleanReply = body.replyText.trim().slice(0, 1000);
            if (cleanReply) {
              target.reply = {
                text: cleanReply,
                repliedAt: now,
                repliedBy: verifiedAdmin.email
              };
            } else {
              target.reply = null;
            }
          }

          target.updatedAt = now;
          all[idx] = target;
          await saveAllReviews(all);

          return new Response(JSON.stringify({
            success: true,
            review: target
          }), { status: 200, headers: reviewsNoStoreHeaders });
        }

        // 6) POST /admin/reviews/delete — Eliminar opinión definitivamente
        if (request.method === 'POST' && path === '/admin/reviews/delete') {
          const body = await request.json();
          const id = String(body && body.id || '').trim();
          if (!id) {
            return new Response(JSON.stringify({ success: false, message: 'Falta ID de la opinión.' }), { status: 400, headers: reviewsNoStoreHeaders });
          }

          const all = await loadAllReviews();
          const next = all.filter(r => r && r.id !== id);
          if (next.length === all.length) {
            return new Response(JSON.stringify({ success: false, message: 'Opinión no encontrada.' }), { status: 404, headers: reviewsNoStoreHeaders });
          }

          await saveAllReviews(next);
          return new Response(JSON.stringify({ success: true, deletedId: id }), {
            status: 200,
            headers: reviewsNoStoreHeaders
          });
        }
      }

      return new Response(JSON.stringify({ success: false, message: 'Ruta no encontrada' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });

    } catch (err) {
      return new Response(JSON.stringify({
        success: false,
        message: err.message || 'Error interno en el Worker de pagos.'
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
  }
};
