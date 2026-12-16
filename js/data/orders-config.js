const ordersConfig = {
    "milestones": {
        "readyDesc": "¡Tu pedido ya está listo! ✅",
        "retiraTitle": "Retiro por Taller",
        "retiraDesc": "Ya podés retirar tu pedido por nuestro domicilio. Coordinaremos el día y horario con vos 🏁",
        "envioTitle": "Despacho de Pedido",
        "envioDesc": "Tu pedido se encuentra en proceso de despacho o en camino. Podés seguir su recorrido en el apartado de abajo ⬇️"
    },
    "conditions": [
        {
            "id": "1",
            "title": "Retiro por Taller:",
            "text": "Una vez finalizado su pedido, coordinaremos previamente el día y horario para que pueda retirarlo por nuestro taller. Las visitas se realizan únicamente con coordinación previa para asegurar nuestra disponibilidad al recibirlo."
        },
        {
            "id": "2",
            "title": "Envíos a Domicilio:",
            "text": "Trabajamos con Correo Argentino, Vía Cargo y Cadetería/Envíos Particulares. Si requiere un transporte en especial, puede coordinarlo con nosotros. La información y número de seguimiento aparecerán automáticamente en esta página una vez despachado."
        },
        {
            "id": "3",
            "title": "Pago de Saldos:",
            "text": "El saldo pendiente deberá abonarse en su totalidad al momento de retirar por el taller o de manera previa al despacho en caso de envío."
        },
        {
            "id": "4",
            "title": "Plazo para Retirar (Abandono):",
            "text": "Una vez listo el pedido, se dispone de un plazo máximo de 30 días hábiles para ser retirado. Transcurrido dicho período, el pedido será considerado como abandonado sin posibilidad de reembolso."
        },
        {
            "id": "5",
            "title": "Cancelaciones y Modificaciones:",
            "text": "Una vez confirmado el pedido, tenés un plazo de 48 hs (dependiendo del producto) para solicitar la cancelación de la compra o modificarla, sujeto a evaluación del estado en taller."
        },
        {
            "id": "6",
            "title": "Facturación:",
            "text": "Emitimos factura sobre el valor del producto (no incluye costo de envío). Si requiere Factura A, deberá informarlo previamente para coordinar los datos correspondientes."
        },
        {
            "id": "7",
            "title": "Contacto y Atención:",
            "text": "Ante cualquier duda o consulta sobre el estado de su pedido, envianos un mensaje por WhatsApp al taller mencionando tu N° de Orden."
        },
        {
            "id": "1786935228019",
            "title": "Tiempo de Elaboración ",
            "text": "Los tiempos de entrega se coordinan previamente mediante un rango estimado de fechas (ej. 5 a 10 días). Hacemos todo lo posible por adelantar las entregas, aunque en casos de fuerza mayor o imprevistos el plazo podría extenderse."
        }
    ],
    "calendar": {
        "workingDays": [
            1,
            2,
            3,
            4,
            5
        ],
        "openTime": "08:00",
        "closeTime": "20:00",
        "cutoffHour": 12,
        "holidays": [
            {
                "date": "2026-01-01",
                "name": "Año Nuevo 🎆",
                "recurring": true
            },
            {
                "date": "2026-02-16",
                "name": "Carnaval (Lunes) 🎭",
                "recurring": false
            },
            {
                "date": "2026-02-17",
                "name": "Carnaval (Martes) 🎭",
                "recurring": false
            },
            {
                "date": "2026-03-23",
                "name": "Feriado Turístico (Puente) 🌴",
                "recurring": false
            },
            {
                "date": "2026-03-24",
                "name": "Día de la Memoria 🇦🇷",
                "recurring": true
            },
            {
                "date": "2026-04-02",
                "name": "Día del Veterano y Caídos en Malvinas 🇦🇷",
                "recurring": true
            },
            {
                "date": "2026-04-03",
                "name": "Viernes Santo ⛪",
                "recurring": false
            },
            {
                "date": "2026-05-01",
                "name": "Día del Trabajador 🛠️",
                "recurring": true
            },
            {
                "date": "2026-05-25",
                "name": "Día de la Revolución de Mayo 🇦🇷",
                "recurring": true
            },
            {
                "date": "2026-06-17",
                "name": "Gral. Martín Miguel de Güemes 🇦🇷",
                "recurring": false
            },
            {
                "date": "2026-06-20",
                "name": "Día de la Bandera 🇦🇷",
                "recurring": true
            },
            {
                "date": "2026-07-09",
                "name": "Día de la Independencia 🇦🇷",
                "recurring": true
            },
            {
                "date": "2026-07-10",
                "name": "Feriado Turístico (Puente) 🌴",
                "recurring": false
            },
            {
                "date": "2026-08-17",
                "name": "Paso a la Inmortalidad del Gral. San Martín 🇦🇷",
                "recurring": false
            },
            {
                "date": "2026-10-12",
                "name": "Día del Respeto a la Diversidad Cultural 🇦🇷",
                "recurring": false
            },
            {
                "date": "2026-11-15",
                "name": "🎂 Cumpleaños de Yonatan — ¡Hoy festejamos en el taller! 🎉",
                "recurring": true
            },
            {
                "date": "2026-11-20",
                "name": "Día de la Soberanía Nacional 🇦🇷",
                "recurring": false
            },
            {
                "date": "2026-12-07",
                "name": "Feriado Turístico (Puente) 🌴",
                "recurring": false
            },
            {
                "date": "2026-12-08",
                "name": "Día de la Inmaculada Concepción 🇦🇷",
                "recurring": true
            },
            {
                "date": "2026-12-24",
                "name": "🎄 Nochebuena — ¡Felices Fiestas! ✨",
                "recurring": true
            },
            {
                "date": "2026-12-25",
                "name": "Navidad 🎅",
                "recurring": true
            },
            {
                "date": "2026-12-31",
                "name": "🥂 Último día del año — ¡Feliz Año Nuevo! ✨",
                "recurring": true
            },
            {
                "date": "2027-01-09",
                "name": "🎂 Cumpleaños de Lucas — ¡Hoy festejamos en el taller! 🎉",
                "recurring": true
            },
            {
                "date": "2027-04-23",
                "name": "🎂 Cumpleaños de Cecilia — ¡Hoy festejamos en el taller! 🎉",
                "recurring": true
            }
        ]
    }
};
