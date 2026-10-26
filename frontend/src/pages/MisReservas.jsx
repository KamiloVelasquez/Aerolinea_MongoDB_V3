import { useEffect, useState, useContext } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { LanguageContext } from '../contexts/LanguageContext';

import { API } from '../api';

function MisReservas() {
  const [reservas, setReservas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelingId, setCancelingId] = useState(null);
  const [user, setUser] = useState(null);
  const navigate = useNavigate();
  const { t } = useContext(LanguageContext);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    if (!token) {
      navigate('/login');
      return;
    }
    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }

    axios.get(`${API}/reservas/mis-reservas`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => {
        setReservas(res.data.map(r => ({...r, pnr: `Reserva ${r.id}`, vuelo: `Vuelo ${r.vuelo_id}`, asiento:'Sin asignar', puerta:'Sin asignar', embarque:r.hora_salida || 'Por confirmar'})));
      })
      .catch(err => {
        if (err.response?.status === 401) {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          navigate('/login');
          return;
        }
        setError(t('reservas.errorLoad'));
      })
      .finally(() => setLoading(false));
  }, [navigate]);

  const cancelarReserva = async (reservaId) => {
    if (!confirm(t('reservas.confirmCancel'))) return;

    setCancelingId(reservaId);
    setError('');
    const token = localStorage.getItem('token');

    try {
      await axios.delete(`${API}/reservas/${reservaId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setReservas(prev => prev.map(r => r.id === reservaId ? {...r, estado_actual:'Cancelada'} : r));
    } catch (err) {
      setError(err.response?.data?.error || t('reservas.errorCancel'));
    } finally {
      setCancelingId(null);
    }
  };

  const verPase = (r) => {
    window.dispatchEvent(new CustomEvent('open-checkin', {
      detail: {
        codigo: r.pnr,
        apellido: user ? user.nombre.split(' ')[user.nombre.split(' ').length - 1] : 'PASAJERO',
        vuelo: r.vuelo,
        asiento: r.asiento,
        puerta: r.puerta,
        origen: `${r.origen} (${r.origenCodigo})`,
        destino: `${r.destino} (${r.destinoCodigo})`,
        autoSubmit: true
      }
    }));
  };

  if (loading) {
    return (
      <section className="main-container" style={{ marginTop: '2rem' }}>
        <div className="spinner"></div>
      </section>
    );
  }

  return (
    <section className="main-container" style={{ marginTop: '2.5rem' }}>
      <div className="page-header-row">
        <div>
          <h2 className="section-title" style={{ marginBottom: '0.2rem' }}>{t('reservas.title')}</h2>
          <p className="section-subtitle" style={{ marginBottom: 0 }}>Consulta tus reservas nuevas y su estado. Las históricas se gestionan en administración.</p>
        </div>
        <Link to="/" className="btn-outline-blue page-header-action">
          {t('reservas.reserveNew')}
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {reservas.length === 0 ? (
        <div className="empty-state" style={{ backgroundColor: 'white', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
          <div className="empty-state-icon">🛫</div>
          <h3>{t('reservas.noReservations')}</h3>
          <p>{t('reservas.noReservationsDescription')}</p>
          <Link to="/" className="btn-search" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.5rem', height: '46px', paddingTop: '12px' }}>
            {t('reservas.exploreFlights')}
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {reservas.map(r => (
            <div className="ticket-card" key={r.id}>
              {/* Ticket header status bar */}
              <div className="ticket-header">
                  <span className="ticket-pnr">{t('reservas.reservationCode')}: <strong>{r.pnr}</strong></span>
                  <span className="ticket-status-badge">{r.estado_actual}</span>
              </div>

              {/* Ticket Body layout */}
              <div className="ticket-body">
                {/* Route layout */}
                <div className="ticket-route-section">
                  <div className="ticket-airport">
                    <span className="airport-code">{r.origenCodigo}</span>
                    <span className="airport-city">{r.origen}</span>
                  </div>
                  <div className="ticket-flight-path">
                    <span className="flight-number">{r.vuelo}</span>
                    <div className="flight-line">
                      <span>✈️</span>
                    </div>
                  </div>
                  <div className="ticket-airport">
                    <span className="airport-code">{r.destinoCodigo}</span>
                    <span className="airport-city">{r.destino}</span>
                  </div>
                </div>

                {/* Info layout */}
                <div className="ticket-info-grid">
                  <div>
                    <span className="info-label">{t('reservas.passenger')}</span>
                    <span className="info-val">{r.pasajero_nombre} {r.pasajero_apellido}</span>
                  </div>
                  <div>
                    <span className="info-label">Salida</span>
                    <span className="info-val">{r.fecha_salida} {r.embarque}</span>
                  </div>
                  <div>
                    <span className="info-label">{t('reservas.seat')}</span>
                    <span className="info-val" style={{ color: '#0b5ed7' }}>{r.asiento}</span>
                  </div>
                  <div>
                    <span className="info-label">{t('reservas.gate')}</span>
                    <span className="info-val">{r.puerta}</span>
                  </div>
                </div>

                {/* Price and actions */}
                <div className="ticket-action-section">
                  <div className="ticket-price-container">
                    <span className="price-label">{t('reservas.totalFare')}</span>
                    <span className="price-val">{r.precio ?? 'Sin tarifa'}</span>
                  </div>
                  <div className="ticket-buttons">
                    <button 
                      className="btn-search btn-bp-action" 
                      disabled title="El sistema no emite pases de embarque"
                    >
                      Pase no disponible
                    </button>
                    <button 
                      className="btn-outline-blue btn-cancel-trip" 
                      onClick={() => cancelarReserva(r.id)}
                      disabled={cancelingId === r.id || r.estado_actual === 'Cancelada'}
                    >
                      {cancelingId === r.id ? t('reservas.canceling') : t('reservas.cancelTrip')}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default MisReservas;
