import { useEffect, useState } from 'react';
import axios from 'axios';
import { API } from '../api';

const POWERBI_URL =
  'https://app.powerbi.com/reportEmbed?reportId=fc14d5d2-2370-4328-9683-ee472452efc2&autoAuth=true&ctid=9e711612-11fe-4bac-bb0d-3817850da69e&actionBarEnabled=true&reportCopilotInEmbed=true';

export default function Admin() {
  const [resumen, setResumen] = useState(null);
  const [reservas, setReservas] = useState({ items: [], total: 0 });
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [snapshot, setSnapshot] = useState(null);
  const [catalogos, setCatalogos] = useState({ rutas: [], aviones: [] });
  const [form, setForm] = useState({
    id_ruta: '',
    id_avion: '',
    fecha_salida: '',
    hora_salida: '',
    duracion_minutos: 60,
  });
  const [mensaje, setMensaje] = useState('');

  const headers = () => ({
    Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
  });

  useEffect(() => {
    Promise.all([
      axios.get(`${API}/admin/resumen`, { headers: headers() }),
      axios.get(`${API}/reservas?page=${page}`, { headers: headers() }),
      axios.get(`${API}/vuelos/catalogos`, { headers: headers() }),
    ])
      .then(([a, b, c]) => {
        setResumen(a.data);
        setReservas(b.data);
        setCatalogos(c.data);
        setError('');
      })
      .catch((e) => {
        setError(e.response?.data?.error || 'No se pudo cargar la administración');
      });
  }, [page]);

  async function cancelar(id) {
    if (!confirm('¿Cancelar conservando el historial?')) return;

    try {
      await axios.delete(`${API}/reservas/${id}`, { headers: headers() });
      setReservas((r) => ({
        ...r,
        items: r.items.map((x) =>
          x.id === id ? { ...x, estado_actual: 'Cancelada' } : x,
        ),
      }));
    } catch (e) {
      setError(e.response?.data?.error || 'No se pudo cancelar');
    }
  }

  async function crear(e) {
    e.preventDefault();

    try {
      const r = await axios.post(
        `${API}/vuelos`,
        {
          ...form,
          id_ruta: Number(form.id_ruta),
          id_avion: Number(form.id_avion),
          duracion_minutos: Number(form.duracion_minutos),
          hora_salida:
            form.hora_salida.length === 5
              ? `${form.hora_salida}:00`
              : form.hora_salida,
        },
        { headers: headers() },
      );
      setMensaje(`Vuelo ${r.data.id} creado`);
    } catch (e) {
      setError(e.response?.data?.error || 'No se pudo crear el vuelo');
    }
  }

  return (
    <section className="main-container admin-completo" style={{ padding: 24 }}>
      <h1>Módulo de administración</h1>

      {error && (
        <p role="alert" className="alert alert-error">
          {error}
        </p>
      )}

      {resumen && (
        <>
          <p>
            Las reservas históricas son visibles solo para administración. No se
            vinculan automáticamente con las cuentas registradas.
          </p>

          <h2>Datos actuales</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
            {Object.entries(resumen.counts).map(([k, v]) => (
              <p key={k}>
                <strong>{k}</strong>: {v}
              </p>
            ))}
          </div>

          <h2>Reservas · {reservas.total}</h2>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  {['ID', 'Pasajero', 'Ruta', 'Tarifa', 'Estado', 'Acción'].map(
                    (x) => (
                      <th key={x}>{x}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {reservas.items.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>
                      {r.pasajero_nombre} {r.pasajero_apellido}
                    </td>
                    <td>
                      {r.origen} → {r.destino}
                    </td>
                    <td>{r.precio ?? 'Sin tarifa'}</td>
                    <td>{r.estado_actual}</td>
                    <td>
                      <button
                        disabled={r.estado_actual === 'Cancelada'}
                        onClick={() => cancelar(r.id)}
                      >
                        Cancelar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Anterior
          </button>{' '}
          Página {page}{' '}
          <button
            disabled={page * 100 >= reservas.total}
            onClick={() => setPage((p) => p + 1)}
          >
            Siguiente
          </button>

          <h2>Crear vuelo</h2>
          <form
            onSubmit={crear}
            style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}
          >
            <label>
              Ruta
              <select
                required
                value={form.id_ruta}
                onChange={(e) => setForm({ ...form, id_ruta: e.target.value })}
              >
                <option value="">Selecciona</option>
                {catalogos.rutas.map((r) => (
                  <option key={r.id_ruta} value={r.id_ruta}>
                    Ruta {r.id_ruta}: aeropuerto {r.id_aeropuerto_origen} →{' '}
                    {r.id_aeropuerto_destino}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Avión
              <select
                required
                value={form.id_avion}
                onChange={(e) => setForm({ ...form, id_avion: e.target.value })}
              >
                <option value="">Selecciona</option>
                {catalogos.aviones.map((a) => (
                  <option key={a.id_avion} value={a.id_avion}>
                    {a.modelo} ({a.capacidad})
                  </option>
                ))}
              </select>
            </label>

            <label>
              Salida
              <input
                required
                type="date"
                value={form.fecha_salida}
                onChange={(e) =>
                  setForm({ ...form, fecha_salida: e.target.value })
                }
              />
            </label>

            <label>
              Hora
              <input
                required
                type="time"
                value={form.hora_salida}
                onChange={(e) =>
                  setForm({ ...form, hora_salida: e.target.value })
                }
              />
            </label>

            <label>
              Duración (min)
              <input
                required
                min="1"
                type="number"
                value={form.duracion_minutos}
                onChange={(e) =>
                  setForm({ ...form, duracion_minutos: e.target.value })
                }
              />
            </label>

            <button type="submit">Crear vuelo</button>
          </form>

          <p role="status">{mensaje}</p>

          <h2>Instantáneas de las vistas BI</h2>
          <p>
            Consulta de hasta 100 filas tomadas al importar. No se actualizan al
            crear o cancelar reservas.
          </p>

          <select
            aria-label="Vista BI"
            defaultValue=""
            onChange={async (e) => {
              if (!e.target.value) {
                setSnapshot(null);
                return;
              }

              try {
                const r = await axios.get(
                  `${API}/admin/instantanea/${e.target.value}`,
                  { headers: headers() },
                );
                setSnapshot(r.data);
              } catch {
                setError('No se pudo consultar la instantánea');
              }
            }}
          >
            <option value="">Selecciona vista</option>
            {resumen.instantaneas.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>

          {snapshot && (
            <pre style={{ maxHeight: 350, overflow: 'auto' }}>
              {JSON.stringify(snapshot.rows, null, 2)}
            </pre>
          )}

          <h2>Power BI externo</h2>
          <p>
            Este informe conserva su enlace original y su conexión anterior.
            Migrar la aplicación NO cambia su fuente de datos. No representa
            automáticamente las nuevas reservas de MongoDB.
          </p>

          <div
            style={{
              width: '100%',
              height: '92vh',
              minHeight: 860,
              maxHeight: 'calc(100vh - 80px)',
              marginTop: 8,
              borderRadius: 16,
              overflow: 'hidden',
              boxShadow: '0 12px 30px rgba(0,0,0,0.12)',
            }}
          >
            <iframe
              title="Power BI externo"
              src={POWERBI_URL}
              width="100%"
              height="100%"
              style={{ border: 0, display: 'block' }}
              allowFullScreen
            />
          </div>
        </>
      )}
    </section>
  );
}
