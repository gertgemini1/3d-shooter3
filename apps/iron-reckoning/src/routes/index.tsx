import { createFileRoute } from '@tanstack/react-router';
import { Game } from '../components/Game';

export const Route = createFileRoute('/')({
  ssr: false,
  head: () => ({ meta: [{ title: 'Iron Reckoning: Arena Deathmatch' }, { name: 'description', content: 'A fast, brutal arena shooter. Game and music created by Carl Gardiner.' }] }),
  component: Home,
});

function Home() {
  const { user } = Route.useRouteContext();
  return <Game user={user ? { firstName: user.firstName, email: user.email } : null} />;
}
