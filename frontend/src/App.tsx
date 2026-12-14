import React, { useState } from 'react';
import { Navbar, ActiveTab } from './components/Navbar';
import { LoginModal } from './components/LoginModal';
import { INITIAL_EVENTS, INITIAL_REGISTRATIONS } from './data/mockData';
import { Evento, Inscripcion, UserRole, UserSession } from './types/cupoya';

// APORTE: ANDRADE
import { EventsCatalogPage } from './pages/andrade/EventsCatalogPage';
import { EventDetailPage } from './pages/andrade/EventDetailPage';
import { EventFormPage } from './pages/andrade/EventFormPage';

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

  const [isLoginOpen, setIsLoginOpen] = useState(false);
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
        onClose={() => setIsLoginOpen(false)}
        onSuccessLogin={(session) => {
          setUser(session);
          setRole(session.rol);
          setIsLoginOpen(false);
        }}
      />
    </div>
  );
}

export default App;