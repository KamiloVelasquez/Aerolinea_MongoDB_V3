import { useEffect, useState, useContext } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { LanguageContext } from '../contexts/LanguageContext';
import DateRangePicker from '../components/DateRangePicker';

import { API } from '../api';

const destinosDestacados = [
  { destino: 'Madrid', img: '/dest_madrid.png' },
  { destino: 'Miami', img: '/dest_miami.png' },
  { destino: 'París', img: '/dest_paris.png' },
];

function Home() {
  const [tarifas, setTarifas] = useState([]);
  const [vueloElegido, setVueloElegido] = useState(null);
  const [tarifaId, setTarifaId] = useState('');
  const [nombrePasajero, setNombrePasajero] = useState('');
  const [apellidoPasajero, setApellidoPasajero] = useState('');
  const [vuelos, setVuelos] = useState([]);
  const [vuelosFiltrados, setVuelosFiltrados] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [reservando, setReservando] = useState(null);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  
  // Search state
  const { t, lang } = useContext(LanguageContext);

  const [origenSearch, setOrigenSearch] = useState('Bogotá (BOG)');
  const [destinoSearch, setDestinoSearch] = useState('Madrid (MAD)');
  const [fechaIda, setFechaIda] = useState(() => {
    const today = new Date();
    return today.toISOString().slice(0, 10);
  });
  const [fechaVuelta, setFechaVuelta] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 7);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [pasajeros, setPasajeros] = useState(t('home.defaultPassengersClass'));
  const [tabActive, setTabActive] = useState('oneway');
  const [activeDot, setActiveDot] = useState(0);

  const navigate = useNavigate();

  useEffect(() => {
    setPasajeros(t('home.defaultPassengersClass'));
  }, [lang]);

  useEffect(() => {
    axios.get(`${API}/vuelos/tarifas`).then(r => setTarifas(r.data)).catch(() => setError('No se pudieron cargar las tarifas'));
    axios.get(`${API}/vuelos`)
      .then(res => {
        setVuelos(res.data);
        setVuelosFiltrados(res.data);
        setError('');
      })
      .catch(() => {
        setError(t('home.errorLoadFlights'));
      })
      .finally(() => setLoading(false));
  }, [t]);

  const reservar = (vueloId) => {
    if (!localStorage.getItem('token')) { navigate('/login'); return; }
    setVueloElegido(vuelos.find(v => v.id === vueloId)); setTarifaId('');
  };
  const confirmarReserva = async (e) => {
    e.preventDefault();
    const vueloId = vueloElegido.id;
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }

    setReservando(vueloId);
    setMensaje('');

    try {
      await axios.post(`${API}/reservas`, { vuelo_id: vueloId, id_tarifa: Number(tarifaId), nombre: nombrePasajero, apellido: apellidoPasajero }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setVueloElegido(null);
      setMensaje('✅ Reserva registrada, pendiente de pago. Consulta Mis reservas.');
      setTimeout(() => setMensaje(''), 4000);
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        navigate('/login');
        return;
      }
      setMensaje('❌ ' + (err.response?.data?.error || t('home.errorReserveFlight')));
      setTimeout(() => setMensaje(''), 4000);
    } finally {
      setReservando(null);
    }
  };

  const swapCities = () => {
    const temp = origenSearch;
    setOrigenSearch(destinoSearch);
    setDestinoSearch(temp);
  };

  const handleBuscarVuelos = (e) => {
    e.preventDefault();
    const origClean = origenSearch.split('(')[0].trim().toLowerCase();
    const destClean = destinoSearch.split('(')[0].trim().toLowerCase();

    const result = vuelos.filter(v => {
      const matchOrig = !origClean || v.origen.toLowerCase().includes(origClean);
      const matchDest = !destClean || v.destino.toLowerCase().includes(destClean);
      return matchOrig && matchDest && (!fechaIda || v.fecha_salida === fechaIda);
    });

    if (result.length > 0) {
      setVuelosFiltrados(result);
      setMensaje(t('home.searchResults', { count: result.length }));
    } else {
      setVuelosFiltrados([]);
      setMensaje('No hay vuelos que coincidan con la ruta y fecha seleccionadas.');
    }

    setTimeout(() => setMensaje(''), 4000);

    const el = document.getElementById('vuelos-seccion');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const getDestinationImage = (destination = '') => {
    const normalizedDestination = destination
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    if (normalizedDestination.includes('madrid')) return '/dest_madrid.png';
    if (normalizedDestination.includes('miami')) return '/dest_miami.png';
    if (normalizedDestination.includes('paris')) return '/dest_paris.png';
    return '/hero_sky.png';
  };

  // Promociones predefinidas tipo AeroViajes con imágenes reales y desplazamiento dinámico
  const ofertasDestacadasAll = vuelos
    .filter(v => v.fecha_salida >= new Date().toISOString().slice(0, 10))
    .slice(0, 7)
    .map(v => ({ ...v, img: getDestinationImage(v.destino) }));

  // Mostrar 3 ofertas desplazadas según el punto activo del carrusel
  const ofertasDestacadas = ofertasDestacadasAll.slice(activeDot, activeDot + 3);
  const totalPaginasOfertas = Math.ceil(ofertasDestacadasAll.length / 3);

  return (
    <>
      {vueloElegido && <div role="dialog" aria-modal="true" aria-label="Confirmar reserva" style={{position:'fixed',inset:0,background:'#0008',zIndex:2000,display:'grid',placeItems:'center'}}>
        <form onSubmit={confirmarReserva} style={{background:'white',padding:24,borderRadius:12,width:'min(95vw,480px)',display:'grid',gap:12}}>
          <h2>{vueloElegido.origen} → {vueloElegido.destino}</h2>
          <p>{vueloElegido.fecha_salida} {vueloElegido.hora_salida} · Un pasajero</p>
          <label>Nombre del pasajero<input required maxLength={100} value={nombrePasajero} onChange={e=>setNombrePasajero(e.target.value)} /></label>
          <label>Apellido del pasajero<input required maxLength={100} value={apellidoPasajero} onChange={e=>setApellidoPasajero(e.target.value)} /></label>
          <label htmlFor="tarifa-reserva">Tarifa</label><select id="tarifa-reserva" required value={tarifaId} onChange={e=>setTarifaId(e.target.value)}><option value="">Selecciona una tarifa</option>{tarifas.map(t=><option key={t.id_tarifa} value={t.id_tarifa}>{t.tipo_tarifa}: {t.precio}</option>)}</select>
          <p>{tarifas.find(t=>String(t.id_tarifa)===tarifaId)?.condiciones}</p>
          <p>Se registra una reserva pendiente. No se realiza ningún cobro.</p>
          {mensaje && <p role="status">{mensaje}</p>}
          <button className="btn-search" disabled={reservando!==null} type="submit">Confirmar reserva</button>
          <button type="button" onClick={()=>setVueloElegido(null)}>Volver</button>
        </form>
      </div>}
      {/* Hero Banner Header */}
      <section className="hero-banner">
        <div className="hero-content">
          <h1 className="hero-title">{t('home.heroTitle')}</h1>
          <p className="hero-subtitle">
            {t('home.heroSubtitle')}
          </p>
        </div>
      </section>

      {/* Floating Flight Search Widget */}
      <div className="search-widget-wrapper">
        <div className="search-widget">
          {/* Tabs */}
          <div className="search-tabs">
            <button
              className={`tab-btn ${tabActive === 'roundtrip' ? 'active' : ''}`}
              disabled title="Reserva cada trayecto por separado"
            >
              <span>⇄</span> {t('home.tabRoundtrip')}
            </button>
            <button
              className={`tab-btn ${tabActive === 'oneway' ? 'active' : ''}`}
              onClick={() => setTabActive('oneway')}
            >
              <span>✈</span> {t('home.tabOneWay')}
            </button>
            <button
              className={`tab-btn ${tabActive === 'multi' ? 'active' : ''}`}
              disabled title="Reserva cada trayecto por separado"
            >
              <span>🔀</span> {t('home.tabMulti')}
            </button>
          </div>

          {/* Form */}
          <form className="search-form" onSubmit={handleBuscarVuelos}>
            <div className="search-route-group">
              <div className="input-box">
                <label>{t('home.origin')}</label>
                <input
                  type="text"
                  value={origenSearch}
                  onChange={(e) => setOrigenSearch(e.target.value)}
                  placeholder="Bogotá (BOG)"
                />
              </div>

              <button type="button" className="btn-swap" onClick={swapCities} title={t('home.swapTitle') || 'Swap origin/destination'}>
                ⇄
              </button>

              <div className="input-box">
                <label>{t('home.destination')}</label>
                <input
                  type="text"
                  value={destinoSearch}
                  onChange={(e) => setDestinoSearch(e.target.value)}
                  placeholder="Madrid (MAD)"
                />
              </div>
            </div>

            {/* Campo unificado de fechas tipo Booking */}
            <div className="input-box booking-date-box" onClick={() => setIsDatePickerOpen(true)}>
              <label>{t('home.dates')}</label>
              <div className="booking-date-value">
                <span>📅 {fechaIda ? fechaIda : '----/--/--'}</span>
                {tabActive === 'roundtrip' && (
                  <span> → {fechaVuelta ? fechaVuelta : '----/--/--'}</span>
                )}
              </div>
            </div>

            {/* Modal / Popover del Calendario Unificado */}
            <DateRangePicker
              isOpen={isDatePickerOpen}
              fechaIda={fechaIda}
              fechaVuelta={fechaVuelta}
              isRoundTrip={tabActive === 'roundtrip'}
              onSelectDates={({ fechaIda: fIda, fechaVuelta: fVuelta }) => {
                if (fIda) setFechaIda(fIda);
                if (fVuelta) setFechaVuelta(fVuelta);
              }}
              onClose={() => setIsDatePickerOpen(false)}
            />

            <div className="input-box search-passengers-box">
              <label>{t('home.passengersAndClass')}</label>
              <select
                disabled title="Una reserva por pasajero; la tarifa se elige al confirmar" className="select-input"
                value={pasajeros}
                onChange={(e) => setPasajeros(e.target.value)}
              >
                <option value={t('home.defaultPassengersClass')}>
                  {t('home.defaultPassengersClass')}
                </option>
                <option value={t('home.passengers2Economy')}>
                  {t('home.passengers2Economy')}
                </option>
                <option value={t('home.passengers1Business')}>
                  {t('home.passengers1Business')}
                </option>
                <option value={t('home.passengers2Business')}>
                  {t('home.passengers2Business')}
                </option>
              </select>
            </div>

            <button className="btn-search" type="submit">
              {t('home.searchFlights')}
            </button>
          </form>

          {/* Trust Badges */}
          <div className="trust-badges">
            <div
              className="badge-item"
              style={{ cursor: 'pointer' }}
              onClick={() => window.dispatchEvent(new CustomEvent('open-infomodal', {
                detail: {
                  title: t('home.badgeTitleBestPrice'),
                  body: t('home.badgeBodyBestPrice'),
                  icon: '🛡️'
                }
              }))}
            >
              <div className="badge-icon">🛡️</div>
              <div>
                <div className="badge-text-title">{t('home.badgeTitleBestPrice')}</div>
                <div className="badge-text-sub">{t('home.badgeSubBestPrice')}</div>
              </div>
            </div>

            <div
              className="badge-item"
              style={{ cursor: 'pointer' }}
              onClick={() => window.dispatchEvent(new CustomEvent('open-infomodal', {
                detail: {
                  title: t('home.badgeTitleSecurePayment'),
                  body: t('home.badgeBodySecurePayment'),
                  icon: '🔒'
                }
              }))}
            >
              <div className="badge-icon">🔒</div>
              <div>
                <div className="badge-text-title">{t('home.badgeTitleSecurePayment')}</div>
                <div className="badge-text-sub">{t('home.badgeSubSecurePayment')}</div>
              </div>
            </div>

            <div
              className="badge-item"
              style={{ cursor: 'pointer' }}
              onClick={() => window.dispatchEvent(new CustomEvent('open-infomodal', {
                detail: {
                  title: t('home.badgeTitleAttention247'),
                  body: t('home.badgeBodyAttention247'),
                  icon: '🕒'
                }
              }))}
            >
              <div className="badge-icon">🕒</div>
              <div>
                <div className="badge-text-title">{t('home.badgeTitleAttention247')}</div>
                <div className="badge-text-sub">{t('home.badgeSubAttention247')}</div>
              </div>
            </div>

            <div
              className="badge-item"
              style={{ cursor: 'pointer' }}
              onClick={() => window.dispatchEvent(new CustomEvent('open-infomodal', {
                detail: {
                  title: t('home.badgeTitleFlexibleChanges'),
                  body: t('home.badgeBodyFlexibleChanges'),
                  icon: '🔄'
                }
              }))}
            >
              <div className="badge-icon">🔄</div>
              <div>
                <div className="badge-text-title">{t('home.badgeTitleFlexibleChanges')}</div>
                <div className="badge-text-sub">{t('home.badgeSubFlexibleChanges')}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Dashboard Section */}
      <main className="main-container">
        {error && <div className="alert alert-error">{error}</div>}
        <p>Reservas individuales de un trayecto. Selecciona la tarifa y el pasajero antes de confirmar. Importes en la moneda configurada por tu aerolínea.</p>
        {mensaje && (
          <div className={`alert ${mensaje.startsWith('✅') || mensaje.startsWith('🔍') ? 'alert-success' : 'alert-error'}`}>
            {mensaje}
          </div>
        )}

        <div className="dashboard-layout">
          {/* Left Side — Ofertas destacadas */}
          <div>
            <div id="ofertas-section">
              <h2 className="section-title">
                {ofertasDestacadasAll.length > 0
                  ? t('home.featuredOffers')
                  : t('home.featuredDestinations')}
              </h2>

              {loading ? (
                <p>{t('home.loadingFlights')}</p>
              ) : ofertasDestacadasAll.length > 0 ? (
                <>
                  <div className="offers-grid">
                    {ofertasDestacadas.map((item) => (
                      <div className="offer-card" key={item.id}>
                        <div className="offer-img-container">
                          <img src={item.img} alt={item.destino} className="offer-img" loading="eager" />
                        </div>
                        <div className="offer-body">
                          <div className="offer-route">{item.origen} → {item.destino}</div>
                          <div className="offer-price-row">
                            <span className="offer-price-label">{item.fecha_salida}</span>
                            <span className="offer-price-val">Tarifa a elegir</span>
                          </div>
                          <button
                            className="offer-btn-book"
                            onClick={() => {
                              reservar(item.id);
                            }}
                          >
                            {t('home.reserve')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {totalPaginasOfertas > 1 && (
                    <div className="pagination-row">
                      <button
                        className="arrow-circle-btn"
                        onClick={() => setActiveDot(prev => Math.max(0, prev - 1))}
                        aria-label="Ofertas anteriores"
                      >
                        ‹
                      </button>
                      {Array.from({ length: totalPaginasOfertas }, (_, idx) => (
                        <button
                          key={idx}
                          className={`dot-btn ${activeDot === idx ? 'active' : ''}`}
                          onClick={() => setActiveDot(idx)}
                          aria-label={`Página ${idx + 1} de ofertas`}
                        ></button>
                      ))}
                      <button
                        className="arrow-circle-btn"
                        onClick={() => setActiveDot(prev => Math.min(totalPaginasOfertas - 1, prev + 1))}
                        aria-label="Ofertas siguientes"
                      >
                        ›
                      </button>
                    </div>
                  )}
                </>
              ) : error ? null : (
                <>
                  <p>{t('home.noUpcomingFlights')}</p>
                  <div className="offers-grid">
                    {destinosDestacados.map((item) => (
                      <div className="offer-card" key={item.destino}>
                        <div className="offer-img-container">
                          <img src={item.img} alt={item.destino} className="offer-img" loading="eager" />
                        </div>
                        <div className="offer-body">
                          <div className="offer-route">{item.destino}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Todos los vuelos de la base de datos */}
            <div id="vuelos-seccion" style={{ marginTop: '2.5rem' }}>
              <h2 className="section-title">{t('home.availableFlights')}</h2>
              {loading ? (
                <p>{t('home.loadingFlights')}</p>
              ) : vuelosFiltrados.length === 0 ? (
                <p>{t('home.noFlights')}</p>
              ) : (
                <div className="offers-grid">
                  {vuelosFiltrados.map(v => (
                    <div className="offer-card" key={v.id}>
                      <div className="offer-body">
                        <div className="offer-route">{v.origen} → {v.destino}</div>
                        <div className="offer-price-row">
                          <span className="offer-price-label">{v.fecha_salida} {v.hora_salida}</span>
                          <span className="offer-price-val">Selecciona tarifa</span>
                        </div>
                        <button
                          className="offer-btn-book"
                          onClick={() => reservar(v.id)}
                          disabled={reservando === v.id}
                        >
                          {reservando === v.id ? t('home.reserving') : t('home.reserve')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar — Promociones & Check-in */}
          <aside className="sidebar-promos">
            {/* Dark Promo Box */}
            <div className="promo-box-dark">
              <div className="promo-icon">🎫</div>
              <h3>{t('home.rightPanelRegisterHeading')}</h3>
              <p>{t('home.rightPanelRegisterDescription')}</p>
              <Link to="/registro">
                <button className="btn-white">{t('home.rightPanelButtonCreateAccount')}</button>
              </Link>
            </div>

            {/* Light Promo Box */}
            <div className="promo-box-light">
              <div className="promo-icon" style={{ fontSize: '1.8rem', marginBottom: '0.6rem' }}>📱</div>
              <h3>{t('home.rightPanelCheckInTitle')}</h3>
              <p>{t('home.rightPanelCheckInDescription')}</p>
              <button
                className="btn-outline-blue"
                disabled title="Check-in no disponible en esta versión"
              >
                {t('home.rightPanelCheckInButton')}
              </button>
            </div>
          </aside>
        </div>

        {/* Bottom Features Banner */}
        <section className="bottom-features">
          <div
            className="feature-item"
            style={{ cursor: 'pointer' }}
            onClick={() => window.dispatchEvent(new CustomEvent('open-infomodal', {
              detail: {
                title: t('home.featureBaggageTitle'),
                body: t('home.featureBaggageBody'),
                icon: '🧳'
              }
            }))}
          >
            <div className="feature-icon">🧳</div>
            <div>
              <div className="feature-title">{t('home.featureBaggageTitle')}</div>
              <div className="feature-desc">{t('home.featureBaggageDesc')}</div>
            </div>
          </div>

          <div
            className="feature-item"
            style={{ cursor: 'pointer' }}
            onClick={() => window.dispatchEvent(new CustomEvent('open-infomodal', {
              detail: {
                title: t('home.featureMilesTitle'),
                body: t('home.featureMilesBody'),
                icon: '✈️'
              }
            }))}
          >
            <div className="feature-icon">✈️</div>
            <div>
              <div className="feature-title">{t('home.featureMilesTitle')}</div>
              <div className="feature-desc">{t('home.featureMilesDesc')}</div>
            </div>
          </div>

          <div
            className="feature-item"
            style={{ cursor: 'pointer' }}
            onClick={() => window.dispatchEvent(new CustomEvent('open-infomodal', {
              detail: {
                title: t('home.featureSafetyTitle'),
                body: t('home.featureSafetyBody'),
                icon: '🛡️'
              }
            }))}
          >
            <div className="feature-icon">🛡️</div>
            <div>
              <div className="feature-title">{t('home.featureSafetyTitle')}</div>
              <div className="feature-desc">{t('home.featureSafetyDesc')}</div>
            </div>
          </div>

          <div
            className="feature-item"
            style={{ cursor: 'pointer' }}
            onClick={() => window.dispatchEvent(new CustomEvent('open-infomodal', {
              detail: {
                title: t('home.featureAppTitle'),
                body: t('home.featureAppBody'),
                icon: '📱'
              }
            }))}
          >
            <div className="feature-icon">📱</div>
            <div>
              <div className="feature-title">{t('home.featureAppTitle')}</div>
              <div className="feature-desc">{t('home.featureAppDesc')}</div>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}

export default Home;
