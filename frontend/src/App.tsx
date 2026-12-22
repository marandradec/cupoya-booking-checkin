import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Navbar, ActiveTab } from './components/Navbar';
import { LoginModal, AuthMode } from './components/LoginModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ApiError, errorMessage, setAccessToken, setUnauthorizedHandler } from './api/client';
import {
  cancelEvent,
  cancelRegistration,
  createEvent,
  getEvent,
  listAllMyEvents,
  listAllMyRegistrations,
  registerToEvent,
  updateEvent,
} from './api/cupoya';
import { Evento, EventoEntrada, Inscripcion, UserRole, UserSession } from './types/cupoya';

// APORTE: ANDRADE
import { EventsCatalogPage } from './pages/andrade/EventsCatalogPage';
import { EventDetailPage } from './pages/andrade/EventDetailPage';
import { EventFormPage } from './pages/andrade/EventFormPage';

// APORTE: BURGOS
import { MyRegistrationsPage } from './pages/burgos/MyRegistrationsPage';

// APORTE: MORA
import { TicketViewPage } from './pages/mora/TicketViewPage';
import { CheckInPage } from './pages/mora/CheckInPage';
import { AttendanceReportPage } from './pages/mora/AttendanceReportPage';

const POLL_MS = 20_000;

// La API no indica si una reserva fue "promovida"; se detecta comparando con lo visto antes
// (estaba en espera y ahora está inscrita). Se guarda por usuario en sessionStorage (solo ids).
function readIds(key: string): Set<number> {
  try {
    const raw = sessionStorage.getItem(key);
    return new Set(raw ? (JSON.parse(raw) as number[]) : []);
  } catch {
    return new Set();
  }
}
function writeIds(key: string, ids: Set<number>): void {
  try {
    sessionStorage.setItem(key, JSON.stringify([...ids]));
  } catch {
    /* sin almacenamiento disponible: solo se pierde el aviso de promoción */
  }
}

export function App() {
  // Al abrir la aplicación NO hay sesión iniciada: se ve el catálogo público.
  const [user, setUser] = useState<UserSession | null>(null);
  const role: UserRole = user?.rol ?? 'estudiante';

  const [activeTab, setActiveTab] = useState<ActiveTab>('eventos');
  const [refreshKey, setRefreshKey] = useState(0);
  const [registrations, setRegistrations] = useState<Inscripcion[]>([]);
  const [registrationsLoading, setRegistrationsLoading] = useState(false);
  const [myEvents, setMyEvents] = useState<Evento[]>([]);

  const [selectedEvent, setSelectedEvent] = useState<Evento | null>(null);
  const [editingEvent, setEditingEvent] = useState<Evento | null>(null);
  const [selectedTicketReg, setSelectedTicketReg] = useState<Inscripcion | null>(null);
  const [ticketOrganizer, setTicketOrganizer] = useState<string | null>(null);

  const [auth, setAuth] = useState<{ open: boolean; mode: AuthMode; reason: string | null }>({
    open: false,
    mode: 'login',
    reason: null,
  });
  const [pendingActionEvent, setPendingActionEvent] = useState<Evento | null>(null);
  const [busyEventId, setBusyEventId] = useState<number | null>(null);
  const [eventToCancel, setEventToCancel] = useState<Evento | null>(null);
  const [cancellingEvent, setCancellingEvent] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMessage(null), 5000);
  }, []);

  const bumpRefresh = () => setRefreshKey((k) => k + 1);

  // ------------------------------------------------------------------ sesión
  const resetSessionState = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setRegistrations([]);
    setMyEvents([]);
    setSelectedTicketReg(null);
    setEditingEvent(null);
    setActiveTab('eventos');
  }, []);

  const handleLogout = () => {
    resetSessionState();
    bumpRefresh();
  };

  useEffect(() => {
    // Token vencido o inválido: se cierra la sesión y se pide iniciar de nuevo.
    setUnauthorizedHandler((error: ApiError) => {
      resetSessionState();
      setRefreshKey((k) => k + 1);
      setAuth({ open: true, mode: 'login', reason: error.message });
    });
    return () => setUnauthorizedHandler(null);
  }, [resetSessionState]);

  const handleLoginSuccess = (session: UserSession, token: string) => {
    setAccessToken(token);
    setUser(session);
    setAuth({ open: false, mode: 'login', reason: null });
    setActiveTab('eventos');
    bumpRefresh();
    if (pendingActionEvent && session.rol === 'estudiante') {
      const ev = pendingActionEvent;
      setPendingActionEvent(null);
      void executeRegistration(ev);
    } else {
      setPendingActionEvent(null);
    }
  };

  const openAuth = (mode: AuthMode, reason: string | null = null) => setAuth({ open: true, mode, reason });

  // ------------------------------------------------------------------ datos del estudiante
  const loadRegistrations = useCallback(
    async (silent: boolean) => {
      if (!user || user.rol !== 'estudiante') return;
      if (!silent) setRegistrationsLoading(true);
      try {
        const list = await listAllMyRegistrations();
        const waitKey = `cupoya:espera:${user.id}`;
        const promoKey = `cupoya:promovidas:${user.id}`;
        const waiting = readIds(waitKey);
        const promoted = readIds(promoKey);
        const newlyPromoted: Inscripcion[] = [];

        for (const reg of list) {
          if (reg.estado === 'en_espera') waiting.add(reg.id);
          if (reg.estado === 'inscrito' && waiting.has(reg.id) && !promoted.has(reg.id)) {
            promoted.add(reg.id);
            newlyPromoted.push(reg);
          }
        }
        writeIds(waitKey, waiting);
        writeIds(promoKey, promoted);

        setRegistrations(list.map((r) => ({ ...r, promovido_automaticamente: promoted.has(r.id) && r.estado === 'inscrito' })));
        if (newlyPromoted.length > 0) {
          showToast(`¡Se liberó un cupo! Pasaste de la lista de espera a inscrito en "${newlyPromoted[0].evento_nombre}".`);
          bumpRefresh();
        }
      } catch (error) {
        if (!silent && !(error instanceof ApiError && error.status === 401)) showToast(errorMessage(error));
      } finally {
        if (!silent) setRegistrationsLoading(false);
      }
    },
    [user, showToast]
  );

  useEffect(() => {
    if (!user || user.rol !== 'estudiante') return;
    void loadRegistrations(false);
    const timer = setInterval(() => void loadRegistrations(true), POLL_MS);
    return () => clearInterval(timer);
  }, [user, loadRegistrations]);

  // ------------------------------------------------------------------ datos del organizador
  useEffect(() => {
    if (!user || user.rol !== 'organizador') return;
    let cancelled = false;
    listAllMyEvents()
      .then((events) => {
        if (!cancelled) setMyEvents(events);
      })
      .catch((error) => {
        if (!cancelled && !(error instanceof ApiError && error.status === 401)) showToast(errorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [user, refreshKey, showToast]);

  // Detalle siempre fresco desde el servidor (cupos y mi inscripción pueden cambiar).
  useEffect(() => {
    if (activeTab !== 'detalle-evento' || !selectedEvent) return;
    let cancelled = false;
    getEvent(selectedEvent.id)
      .then((fresh) => {
        if (!cancelled) setSelectedEvent(fresh);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, selectedEvent?.id, refreshKey]);

  // ------------------------------------------------------------------ eventos (ANDRADE)
  const handleSaveEvent = async (payload: EventoEntrada, editingId?: number) => {
    try {
      if (editingId) {
        await updateEvent(editingId, payload);
        showToast('Evento actualizado correctamente.');
      } else {
        await createEvent(payload);
        showToast('Evento publicado correctamente y visible en el catálogo.');
      }
    } catch (error) {
      throw new Error(errorMessage(error));
    }
    setEditingEvent(null);
    setActiveTab('eventos');
    bumpRefresh();
  };

  const confirmCancelEvent = async () => {
    if (!eventToCancel) return;
    setCancellingEvent(true);
    try {
      const result = await cancelEvent(eventToCancel.id);
      showToast(
        `Evento "${eventToCancel.nombre}" cancelado. ${result.inscripciones_afectadas} inscripciones marcadas como afectadas.`
      );
      bumpRefresh();
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      setCancellingEvent(false);
      setEventToCancel(null);
    }
  };

  // ------------------------------------------------------------------ inscripciones (BURGOS)
  const executeRegistration = async (ev: Evento) => {
    setBusyEventId(ev.id);
    try {
      const result = await registerToEvent(ev.id);
      showToast(result.mensaje);
      await loadRegistrations(true);
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      setBusyEventId(null);
      bumpRefresh();
    }
  };

  const handleRegisterAction = (ev: Evento) => {
    if (!user) {
      setPendingActionEvent(ev);
      openAuth('login', 'Inicia sesión para reservar tu cupo.');
      return;
    }
    if (user.rol !== 'estudiante') {
      showToast('Solo los estudiantes pueden inscribirse a eventos.');
      return;
    }
    void executeRegistration(ev);
  };

  const handleCancelRegistration = async (registrationId: number): Promise<string> => {
    try {
      const result = await cancelRegistration(registrationId);
      await loadRegistrations(true);
      return result.mensaje;
    } finally {
      bumpRefresh();
    }
  };

  // ------------------------------------------------------------------ navegación
  const navigate = (tab: ActiveTab) => {
    if (tab === 'mis-inscripciones' && !user) {
      openAuth('login', 'Inicia sesión para ver tus inscripciones.');
      return;
    }
    if (tab === 'crear-evento') setEditingEvent(null);
    setActiveTab(tab);
  };

  const openEvent = (ev: Evento) => {
    setSelectedEvent(ev);
    setActiveTab('detalle-evento');
  };

  const openTicket = (reg: Inscripcion) => {
    setSelectedTicketReg(reg);
    setTicketOrganizer(null);
    setActiveTab('ticket');
    getEvent(reg.evento_id)
      .then((ev) => setTicketOrganizer(ev.organizador_nombre))
      .catch(() => undefined);
  };

  const activeEventsForCheckIn = myEvents.filter((e) => e.estado === 'activo');
  const detailRegistration = selectedEvent
    ? registrations.find((r) => r.evento_id === selectedEvent.id && (r.estado === 'inscrito' || r.estado === 'en_espera'))
    : undefined;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        activeTab={activeTab}
        role={role}
        user={user}
        onNavigate={navigate}
        onOpenLogin={() => openAuth('login')}
        onOpenRegister={() => openAuth('register')}
        onLogout={handleLogout}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#003366] text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-lg border border-sky-400/30"
        >
          {toastMessage}
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {activeTab === 'eventos' && (
          <EventsCatalogPage
            role={role}
            isAuthenticated={Boolean(user)}
            registrations={registrations}
            refreshKey={refreshKey}
            busyEventId={busyEventId}
            onSelectEvent={openEvent}
            onRegisterAction={handleRegisterAction}
            onCreateNewClick={() => {
              setEditingEvent(null);
              setActiveTab('crear-evento');
            }}
            onEditEventClick={(ev) => {
              setEditingEvent(ev);
              setActiveTab('crear-evento');
            }}
            onCancelEventClick={setEventToCancel}
          />
        )}

        {activeTab === 'detalle-evento' && selectedEvent && (
          <EventDetailPage
            event={selectedEvent}
            role={role}
            registration={detailRegistration}
            busy={busyEventId === selectedEvent.id}
            onBack={() => setActiveTab('eventos')}
            onRegisterAction={handleRegisterAction}
            onEditClick={(ev) => {
              setEditingEvent(ev);
              setActiveTab('crear-evento');
            }}
          />
        )}

        {activeTab === 'crear-evento' && role === 'organizador' && (
          <EventFormPage
            key={editingEvent?.id ?? 'nuevo'}
            initialEvent={editingEvent}
            onSave={handleSaveEvent}
            onCancelForm={() => {
              setEditingEvent(null);
              setActiveTab('eventos');
            }}
          />
        )}

        {activeTab === 'mis-inscripciones' && user?.rol === 'estudiante' && (
          <MyRegistrationsPage
            registrations={registrations}
            loading={registrationsLoading}
            onViewTicket={openTicket}
            onCancelRegistration={handleCancelRegistration}
            onExploreEvents={() => setActiveTab('eventos')}
          />
        )}

        {activeTab === 'ticket' && selectedTicketReg && user?.rol === 'estudiante' && (
          <TicketViewPage
            registration={selectedTicketReg}
            studentName={user.nombre_completo}
            organizerName={ticketOrganizer}
            onBack={() => setActiveTab('mis-inscripciones')}
          />
        )}

        {activeTab === 'check-in' && user?.rol === 'organizador' && <CheckInPage events={activeEventsForCheckIn} />}

        {activeTab === 'reportes' && user?.rol === 'organizador' && <AttendanceReportPage events={myEvents} />}
      </main>

      <footer className="bg-white border-t border-slate-200 py-5 px-4 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="font-bold text-[#003366]">CupoYa · Gestión de Eventos Universitarios</span>
          <span>Escuela Superior Politécnica del Litoral (ESPOL) · Guayaquil, Ecuador</span>
        </div>
      </footer>

      <ConfirmDialog
        open={eventToCancel !== null}
        title="¿Cancelar este evento?"
        message={`Se cancelará "${eventToCancel?.nombre ?? ''}". Todas las inscripciones quedarán marcadas como afectadas y sus tickets serán anulados. Esta acción no se puede deshacer.`}
        confirmLabel="Sí, cancelar evento"
        busy={cancellingEvent}
        onConfirm={() => void confirmCancelEvent()}
        onCancel={() => setEventToCancel(null)}
      />

      <LoginModal
        isOpen={auth.open}
        initialMode={auth.mode}
        reason={auth.reason}
        onClose={() => {
          setAuth({ open: false, mode: 'login', reason: null });
          setPendingActionEvent(null);
        }}
        onSuccessLogin={handleLoginSuccess}
      />
    </div>
  );
}

export default App;
