const db = require('../config/db');
db.initializeDatabase().then(() => console.log('Colecciones e índices preparados; no se insertaron ni eliminaron datos.')).catch(() => { console.error('No se pudieron preparar los índices. Revisa URI, red, permisos y posibles duplicados.'); process.exitCode = 1; }).finally(db.close);
