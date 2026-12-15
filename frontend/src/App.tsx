import React, { useState } from 'react';
import { Navbar, ActiveTab } from './components/Navbar';
import { LoginModal } from './components/LoginModal';
import {INITIAL_EVENTS, INITIAL_REGISTRATIONS, INITIAL_REPORTS,} from './data/mockData'; //Aporte Mora M3
import { Evento, Inscripcion, UserRole, UserSession } from './types/cupoya';

// APORTE: ANDRADE
import { EventsCatalogPage } from './pages/andrade/EventsCatalogPage';
import { EventDetailPage } from './pages/andrade/EventDetailPage';
import { EventFormPage } from './pages/andrade/EventFormPage';

// APORTE: BURGOS
import { MyRegistrationsPage } from './pages/burgos/MyRegistrationsPage';

// APORTE: MORA
import { TicketViewPage } from './pages/mora/TicketViewPage';

import { CheckInPage } from './pages/mora/CheckInPage';

import { AttendanceReportPage } from './pages/mora/AttendanceReportPage'; //Aporte Mora M5   supongo?

export function App() {
  const [role, setRole] = useState<UserRole>('estudiante');
  const [user, setUser] = useState<UserSession | null>({
    id: 1,
    nombre_completo: 'María Cristina Andrade',
    correo: 'marcrand@espol.edu.ec',
    rol: 'estudiante',
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('eventos');
  const [events, setEvents] = useState<Evento[]>(INITIAL_EVENTS);
  const [registrations, setRegistrations] = useState<Inscripcion[]>(INITIAL_REGISTRATIONS);

  const [selectedEvent, setSelectedEvent] = useState<Evento | null>(null);
  const [editingEvent, setEditingEvent] = useState<Evento | null>(null);

  // Aporte: Mora
  const [selectedTicketReg, setSelectedTicketReg] = useState<Inscripcion | null>(null);

  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [pendingActionEvent, setPendingActionEvent] = useState<Evento | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4500);
  };

  const handleSwitchRole = (newRole: UserRole) => {
    setRole(newRole);
    setUser({
      id: newRole === 'organizador' ? 10 : 1,
      nombre_completo: newRole === 'organizador' ? 'Organizador FIEC' : 'María Cristina Andrade',
      correo: newRole === 'organizador' ? 'organizador@espol.edu.ec' : 'marcrand@espol.edu.ec',
      rol: newRole,
    });
    setActiveTab('eventos');
  };

  // APORTE: ANDRADE - Crear o editar evento en estado local
  const handleSaveEvent = (
    payload: Omit<
      Evento,
      'id' | 'organizador_id' | 'organizador_nombre' | 'cupos_ocupados' | 'cupos_disponibles' | 'en_espera' | 'estado'
    >,
    editingId?: number
  ) => {
    if (editingId) {
      setEvents((prev) =>
        prev.map((ev) => {
          if (ev.id !== editingId) return ev;
          const nuevosDisponibles = Math.max(0, payload.cupos_totales - ev.cupos_ocupados);
          return {
            ...ev,
            ...payload,
            cupos_disponibles: nuevosDisponibles,
          };
        })
      );
      showToast('Evento actualizado correctamente.');
    } else {
      const created: Evento = {
        id: Date.now(),
        organizador_id: user?.id ?? 10,
        organizador_nombre: user?.nombre_completo ?? 'Organizador ESPOL',
        ...payload,
        cupos_ocupados: 0,
        cupos_disponibles: payload.cupos_totales,
        en_espera: 0,
        estado: 'activo',
      };
      setEvents((prev) => [created, ...prev]);
      showToast('Evento publicado exitosamente.');
    }
    setEditingEvent(null);
    setActiveTab('eventos');
  };

  // APORTE: ANDRADE - Cancelar evento y marcar inscritos como afectados
  const handleCancelEvent = (targetEvent: Evento) => {
    const confirmed = window.confirm(
      `¿Confirmas cancelar "${targetEvent.nombre}"? Todas las inscripciones quedarán marcadas como afectadas y sus tickets serán anulados.`
    );
    if (!confirmed) return;

    setEvents((prev) =>
      prev.map((ev) => (ev.id === targetEvent.id ? { ...ev, estado: 'cancelado' } : ev))
    );
    setRegistrations((prev) =>
      prev.map((reg) =>
        reg.evento_id === targetEvent.id
          ? { ...reg, estado: 'evento_cancelado', ticket_codigo: null }
          : reg
      )
    );
    showToast(`Evento "${targetEvent.nombre}" cancelado. Inscritos marcados como afectados.`);
  };

  // APORTE: BURGOS - Inscripción o ingreso a lista de espera
  const executeRegistration = (ev: Evento) => {
    const isFull = ev.cupos_disponibles === 0;
    const newReg: Inscripcion = {
      id: Date.now(),
      evento_id: ev.id,
      evento_nombre: ev.nombre,
      evento_fecha: ev.fecha,
      evento_hora: ev.hora,
      evento_lugar: ev.lugar,
      evento_categoria: ev.categoria,
      organizador_nombre: ev.organizador_nombre,
      estado: isFull ? 'en_espera' : 'inscrito',
      posicion_en_espera: isFull ? ev.en_espera + 1 : null,
      ticket_codigo: isFull
        ? null
        : `CY-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random()
            .toString(36)
            .substring(2, 6)
            .toUpperCase()}-7F2A-9B1C`,
    };

    setRegistrations((prev) => [newReg, ...prev]);
    setEvents((prev) =>
      prev.map((item) => {
        if (item.id !== ev.id) return item;
        if (isFull) {
          return { ...item, en_espera: item.en_espera + 1 };
        }
        return {
          ...item,
          cupos_ocupados: item.cupos_ocupados + 1,
          cupos_disponibles: Math.max(0, item.cupos_disponibles - 1),
        };
      })
    );

    showToast(
      isFull
        ? `Te uniste a la lista de espera de "${ev.nombre}" (Posición #${ev.en_espera + 1}).`
        : `¡Inscripción realizada! Tu cupo en "${ev.nombre}" está confirmado.`
    );
  };

  const handleRegisterAction = (ev: Evento) => {
    if (!user) {
      setPendingActionEvent(ev);
      setIsLoginOpen(true);
      return;
    }
    executeRegistration(ev);
  };

  // APORTE: BURGOS - Cancelar reserva y promover siguiente en espera
  const handleCancelRegistration = (registrationId: number) => {
    const target = registrations.find((r) => r.id === registrationId);
    if (!target) return;

    setRegistrations((prev) =>
      prev.map((r) =>
        r.id === registrationId
          ? { ...r, estado: 'cancelado', ticket_codigo: null, posicion_en_espera: null }
          : r
      )
    );

    setEvents((prev) =>
      prev.map((ev) => {
        if (ev.id !== target.evento_id) return ev;
        if (target.estado === 'inscrito') {
          if (ev.en_espera > 0) {
            return { ...ev, en_espera: ev.en_espera - 1 };
          }
          return {
            ...ev,
            cupos_ocupados: Math.max(0, ev.cupos_ocupados - 1),
            cupos_disponibles: ev.cupos_disponibles + 1,
          };
        }
        return { ...ev, en_espera: Math.max(0, ev.en_espera - 1) };
      })
    );
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        activeTab={activeTab}
        role={role}
        user={user}
        onNavigate={(tab) => {
          if (tab === 'crear-evento') setEditingEvent(null);
          setActiveTab(tab);
        }}
        onSwitchRole={handleSwitchRole}
        onOpenLogin={() => setIsLoginOpen(true)}
        onLogout={() => {
          setUser(null);
          setActiveTab('eventos');
        }}
      />

      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#003366] text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-lg border border-sky-400/30">
          {toastMessage}
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {activeTab === 'eventos' && (
          <EventsCatalogPage
            events={events}
            registrations={registrations}
            role={role}
            isAuthenticated={Boolean(user)}
            onSelectEvent={(ev) => {
              setSelectedEvent(ev);
              setActiveTab('detalle-evento');
            }}
            onRegisterAction={handleRegisterAction}
            onCreateNewClick={() => {
              setEditingEvent(null);
              setActiveTab('crear-evento');
            }}
            onEditEventClick={(ev) => {
              setEditingEvent(ev);
              setActiveTab('crear-evento');
            }}
            onCancelEventClick={handleCancelEvent}
          />
        )}

        {activeTab === 'detalle-evento' && selectedEvent && (
          <EventDetailPage
            event={events.find((e) => e.id === selectedEvent.id) ?? selectedEvent}
            role={role}
            registration={registrations.find(
              (r) =>
                r.evento_id === selectedEvent.id &&
                (r.estado === 'inscrito' || r.estado === 'en_espera')
            )}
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
            initialEvent={editingEvent}
            onSave={handleSaveEvent}
            onCancelForm={() => {
              setEditingEvent(null);
              setActiveTab('eventos');
            }}
          />
        )}

        {activeTab === 'mis-inscripciones' && role === 'estudiante' && (
          <MyRegistrationsPage
            registrations={registrations}
            onViewTicket={(reg) => {
              setSelectedTicketReg(reg);
              setActiveTab('ticket');
            }}
            onCancelRegistration={handleCancelRegistration}
            onExploreEvents={() => setActiveTab('eventos')}
          />
        )}
      
        {/* APORTE: MORA - Visualización del ticket */}
        {activeTab === 'ticket' && selectedTicketReg && role === 'estudiante' && (
          <TicketViewPage
            registration={selectedTicketReg}
            studentName={user?.nombre_completo ?? 'Estudiante'}
            onBack={() => setActiveTab('mis-inscripciones')}
          />
        )}
        {/* APORTE: MORA - Check-in */}
        {activeTab === 'check-in' && role === 'organizador' && (
          <CheckInPage
            events={events}
            initialAttendees={INITIAL_REPORTS[0].ultimos_asistentes}
          />
        )}
        {/* APORTE: MORA - Reportes */}
        {activeTab === 'reportes' && role === 'organizador' && (
          <AttendanceReportPage reports={INITIAL_REPORTS} />
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-5 px-4 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="font-bold text-[#003366]">CupoYa · Gestión de Eventos Universitarios</span>
          <span>Escuela Superior Politécnica del Litoral (ESPOL) · Guayaquil, Ecuador</span>
        </div>
      </footer>

      <LoginModal
        isOpen={isLoginOpen}
        defaultRole={role}
        onClose={() => {
          setIsLoginOpen(false);
          setPendingActionEvent(null);
        }}
        onSuccessLogin={(session) => {
          setUser(session);
          setRole(session.rol);
          setIsLoginOpen(false);
          if (pendingActionEvent) {
            executeRegistration(pendingActionEvent);
            setPendingActionEvent(null);
          }
        }}
      />
    </div>
  );
}

export default App;