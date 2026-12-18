// js/data/routes-config.js
// Glosario maestro de páginas y atajos cortos (Short URLs) de La Tarima.
// Editado automáticamente desde Panel Admin → Diseño → Glosario & Atajos URL.
window.routesConfig = [
    {
        "id": "home",
        "name": "Inicio",
        "group": "Tienda",
        "description": "Portada principal de la tienda con destacados y ofertas.",
        "targetType": "view",
        "target": "view-home",
        "aliases": [
            "inicio",
            "home"
        ],
        "system": true
    },
    {
        "id": "categories",
        "name": "Categorías",
        "group": "Tienda",
        "description": "Listado visual de todas las categorías de muebles.",
        "targetType": "view",
        "target": "view-categories",
        "aliases": [
            "categorias",
            "cat",
            "c"
        ],
        "system": true
    },
    {
        "id": "catalogo",
        "name": "Catálogo Completo",
        "group": "Tienda",
        "description": "Catálogo unificado con buscador y filtros.",
        "targetType": "view",
        "target": "view-catalogo",
        "aliases": [
            "catalogo",
            "productos",
            "tienda"
        ],
        "system": true
    },
    {
        "id": "offers",
        "name": "Ofertas & Combos",
        "group": "Tienda",
        "description": "Promociones activas, combos y descuentos especiales.",
        "targetType": "view",
        "target": "view-offers",
        "aliases": [
            "ofertas",
            "promos",
            "combos"
        ],
        "system": true
    },
    {
        "id": "videos",
        "name": "Videos",
        "group": "Tienda",
        "description": "Galería de videos cortos de productos en el taller.",
        "targetType": "view",
        "target": "view-videos",
        "aliases": [
            "videos",
            "video"
        ],
        "system": true
    },
    {
        "id": "musica-taller",
        "name": "Música del taller",
        "group": "Tienda",
        "description": "Playlist y reproductor de audio del taller (Edición Fiestas).",
        "targetType": "view",
        "target": "view-musica-taller",
        "aliases": [
            "musica-taller",
            "taller-musica"
        ],
        "system": true
    },
    {
        "id": "about",
        "name": "Nosotros",
        "group": "Tienda",
        "description": "Historia del taller, ubicación en Hurlingham y contacto.",
        "targetType": "view",
        "target": "view-about",
        "aliases": [
            "nosotros",
            "contacto",
            "taller"
        ],
        "system": true
    },
    {
        "id": "search",
        "name": "Buscador",
        "group": "Tienda",
        "description": "Vista de búsqueda directa de productos.",
        "targetType": "view",
        "target": "view-search",
        "aliases": [
            "buscar",
            "buscador"
        ],
        "system": true
    },
    {
        "id": "cart",
        "name": "Carrito",
        "group": "Tienda",
        "description": "Carrito de compras y resumen del pedido actual.",
        "targetType": "view",
        "target": "view-profile",
        "aliases": [
            "carrito",
            "cart"
        ],
        "system": true
    },
    {
        "id": "my-orders",
        "name": "Mis Compras",
        "group": "Tienda",
        "description": "Historial de pedidos realizados por el cliente.",
        "targetType": "view",
        "target": "view-my-orders",
        "aliases": [
            "mis-compras",
            "compras"
        ],
        "system": true
    },
    {
        "id": "pedidos",
        "name": "Seguimiento de Pedidos",
        "group": "Tienda",
        "description": "Consulta del estado de fabricación y envío por número de orden.",
        "targetType": "view",
        "target": "view-pedidos",
        "aliases": [
            "pedidos",
            "seguimiento",
            "envio"
        ],
        "system": true
    },
    {
        "id": "user-profile",
        "name": "Mi Perfil",
        "group": "Tienda",
        "description": "Datos personales y cuenta del cliente.",
        "targetType": "view",
        "target": "view-user-profile",
        "aliases": [
            "perfil",
            "mi-perfil"
        ],
        "system": true
    },
    {
        "id": "addresses",
        "name": "Mis Direcciones",
        "group": "Tienda",
        "description": "Direcciones de envío guardadas.",
        "targetType": "view",
        "target": "view-addresses",
        "aliases": [
            "direcciones",
            "mis-direcciones"
        ],
        "system": true
    },
    {
        "id": "notifications",
        "name": "Notificaciones / Avisos",
        "group": "Tienda",
        "description": "Centro de novedades y avisos para clientes.",
        "targetType": "view",
        "target": "view-notifications",
        "aliases": [
            "avisos"
        ],
        "system": true
    },
    {
        "id": "calcular",
        "name": "Calculadora de Altura",
        "group": "Apps & Herramientas",
        "description": "Herramienta para calcular la altura ideal de barandas/muebles.",
        "targetType": "view",
        "target": "view-calculator",
        "aliases": [
            "calcular",
            "calculador"
        ],
        "system": true
    },
    {
        "id": "mayorista",
        "name": "Mayorista",
        "group": "Apps & Herramientas",
        "description": "Portal de precios y compras mayoristas.",
        "targetType": "view",
        "target": "view-mayorista",
        "aliases": [
            "mayorista",
            "mayoristas"
        ],
        "system": true
    },
    {
        "id": "stock",
        "name": "Control de Stock",
        "group": "Apps & Herramientas",
        "description": "App de control de inventario interno del taller.",
        "targetType": "view",
        "target": "view-stock",
        "aliases": [
            "stock",
            "inventario"
        ],
        "system": true
    },
    {
        "id": "editor-fotos",
        "name": "Editor de Fotos",
        "group": "Apps & Herramientas",
        "description": "Herramienta para editar y preparar fotos de productos.",
        "targetType": "file",
        "target": "apps/editor-fotos.html",
        "aliases": [
            "editor",
            "edit"
        ],
        "system": true
    },
    {
        "id": "ayudin",
        "name": "Ayudín para Emprendedores",
        "group": "Apps & Herramientas",
        "description": "Utilidades y calculadoras para emprendedores.",
        "targetType": "view",
        "target": "view-ayudin",
        "aliases": [
            "ayudin",
            "help",
            "herramientas"
        ],
        "system": true
    },
    {
        "id": "musica-app",
        "name": "Música & Enganchados (App)",
        "group": "Apps & Herramientas",
        "description": "Reproductor interno de enganchados y demos musicales.",
        "targetType": "view",
        "target": "view-musica",
        "aliases": [
            "musica",
            "music",
            "enganchados",
            "musicas"
        ],
        "system": true
    },
    {
        "id": "cortes-app",
        "name": "Calculadora de Cortes",
        "group": "Apps & Herramientas",
        "description": "App independiente de cortes de madera a medida.",
        "targetType": "file",
        "target": "apps/cortes.html",
        "aliases": [
            "cortes"
        ],
        "system": true
    },
    {
        "id": "cajones-app",
        "name": "Calculadora de Cajones",
        "group": "Apps & Herramientas",
        "description": "App independiente de cajones CrossFit / madera.",
        "targetType": "file",
        "target": "apps/cajon.html",
        "aliases": [
            "cajon",
            "cajones"
        ],
        "system": true
    },
    {
        "id": "ml-matcher",
        "name": "Vinculador Mercado Libre",
        "group": "Apps & Herramientas",
        "description": "Herramienta para emparejar publicaciones de Mercado Libre.",
        "targetType": "file",
        "target": "apps/ml-matcher.html",
        "aliases": [
            "ml-matcher",
            "vincular-ml"
        ],
        "system": true
    },
    {
        "id": "scanner",
        "name": "Escáner QR / Códigos",
        "group": "Apps & Herramientas",
        "description": "Escáner móvil para códigos de productos y órdenes.",
        "targetType": "file",
        "target": "apps/scanner.html",
        "aliases": [
            "scanner",
            "escaner"
        ],
        "system": true
    },
    {
        "id": "admin",
        "name": "Panel de Administración",
        "group": "Administración",
        "description": "Panel principal de gestión de pedidos, catálogo y diseño.",
        "targetType": "view",
        "target": "view-admin",
        "aliases": [
            "admin",
            "panel"
        ],
        "system": true
    },
    {
        "id": "pedidos-admin",
        "name": "Pedidos Admin",
        "group": "Administración",
        "description": "Vista dedicada de administración de pedidos.",
        "targetType": "view",
        "target": "view-pedidos-admin",
        "aliases": [
            "pedidos-admin",
            "admin-pedidos"
        ],
        "system": true
    },
    {
        "id": "vender",
        "name": "Vender",
        "group": "Administración",
        "description": "Acceso rápido de venta / creación de pedidos.",
        "targetType": "view",
        "target": "view-vender",
        "aliases": [
            "vender"
        ],
        "system": true
    }
];
