# Aerolínea MongoDB V3 — 12 tablas
Versión adaptada al esquema recibido el 25-10-2026. Abrir **docs/GUIA_COMPLETA.pdf** o docs/GUIA_COMPLETA.txt.

No mezclar con la entrega inicial de tres tablas ni con el complemento de archivo.

```powershell
npm ci --prefix backend
npm ci --prefix frontend
Copy-Item '.\backend\.env.example' '.\backend\.env'
# Completar .env localmente, sin compartirlo.
npm run migrate:check --prefix backend
# Con respaldo, origen sin escrituras y destino vacío:
npm run migrate:apply --prefix backend
npm run migrate:verify --prefix backend
# En dos terminales:
npm start --prefix backend
npm run dev --prefix frontend
```
Reservas históricas: solo administrador. Nuevas: propietario explícito, tarifa, pasajero e historial. Cancelación sin borrar registros; pagos confirmados requieren gestión aparte.
Vistas BI: instantáneas, no cálculos dinámicos. Power BI externo conserva fuente anterior. No incluye pasarela de pago ni check-in real. No se despliega automáticamente.

Ver docs/VERIFICACION.md para pruebas y límites. Los SQL privados y credenciales NO están incluidos.
