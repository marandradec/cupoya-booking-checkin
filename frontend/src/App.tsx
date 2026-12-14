import React, { useState } from 'react';
import { Navbar, ActiveTab } from './components/Navbar';
import { LoginModal } from './components/LoginModal';
import { INITIAL_EVENTS, INITIAL_REGISTRATIONS } from './data/mockData';
import { Evento, Inscripcion, UserRole, UserSession } from './types/cupoya';
import { MyRegistrationsPage } from './pages/burgos/MyRegistrationsPage';

export function App() {
  const [role, setRole] = useState<UserRole>('estudiante');
  const [user, setUser] = useState<UserSession | null>({
    id: 1,
    nombre_completo: 'María Cristina Andrade',
    correo: 'marcrand@espol.edu.ec',
    rol: 'estudiante',
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('mis-inscripciones');
  const [events, setEvents] = useState<Evento[]>(INITIAL_EVENTS);
  const [registrations, setRegistrations] = useState<Inscripcion[]>(INITIAL_REGISTRATIONS);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [pendingActionEvent, setPendingActionEvent] = useState<Evento | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4500);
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
        onNavigate={(tab) => setActiveTab(tab)}
        onSwitchRole={(newRole) => setRole(newRole)}
        onOpenLogin={() => {}}
        onLogout={() => setUser(null)}
      />
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#003366] text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-lg">
          {toastMessage}
        </div>
      )}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {activeTab === 'mis-inscripciones' && role === 'estudiante' && (
          <MyRegistrationsPage
            registrations={registrations}
            onViewTicket={(reg) => showToast(`Ticket: ${reg.ticket_codigo ?? 'Sin código'}`)}
            onCancelRegistration={() => {}}
            onExploreEvents={() => setActiveTab('eventos')}
          />
        )}
      </main>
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