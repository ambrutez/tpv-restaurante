import { useNavigate } from 'react-router-dom';

const roles = [
  {
    path: '/camarero',
    label: 'Camarero',
    emoji: '🧑‍🍳',
    desc: 'Gestionar mesas y pedidos',
    color: 'bg-orange-500 hover:bg-orange-600',
  },
  {
    path: '/cocina',
    label: 'Cocina',
    emoji: '🍳',
    desc: 'Ver pedidos de comida',
    color: 'bg-red-500 hover:bg-red-600',
  },
  {
    path: '/barra',
    label: 'Barra',
    emoji: '🍷',
    desc: 'Ver pedidos de barra',
    color: 'bg-purple-500 hover:bg-purple-600',
  },
  {
    path: '/admin',
    label: 'Administración',
    emoji: '📊',
    desc: 'Gestión y configuración',
    color: 'bg-blue-500 hover:bg-blue-600',
  },
];

export default function Home() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gray-900 p-6">
      <div className="mb-10 text-center">
        <div className="text-6xl mb-3">🍽️</div>
        <h1 className="text-4xl font-bold text-white">TPV Restaurante</h1>
        <p className="text-gray-400 mt-2">Selecciona tu puesto</p>
      </div>

      <div className="grid grid-cols-2 gap-4 w-full max-w-md">
        {roles.map((role) => (
          <button
            key={role.path}
            onClick={() => navigate(role.path)}
            className={`${role.color} text-white rounded-2xl p-6 flex flex-col items-center gap-2
              transition-all active:scale-95 shadow-lg`}
          >
            <span className="text-5xl">{role.emoji}</span>
            <span className="text-xl font-bold">{role.label}</span>
            <span className="text-sm opacity-80 text-center">{role.desc}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
