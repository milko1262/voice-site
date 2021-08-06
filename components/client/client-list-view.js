import clsx from 'clsx';
import { clients$ } from 'observables/clients';
import { useObservable } from 'rxjs-hooks';
import ClientDisplay from './client-display';

function ClientListView({ closeSession }) {
  const clients = useObservable(() => clients$, []);
  return (
    <div className={clsx('min-h-screen')}>
      <div
        className={clsx(
          'mt-3	px-6 py-4 flex flex-col items-stretch',
          'sm:grid sm:grid-cols-2 sm:items-start sm:gap-y-3 sm:gap-x-2',
          'md:grid-cols-2 md:gap-y-1 md:gap-x-2 md:py-15',
          'lg:px-12 lg:grid-cols-3 lg:gap-y-5 lg:gap-x-10 lg:py-5'
        )}
      >
        {clients.map((client) => (
          <ClientDisplay
            key={client.uuid}
            client={client}
            closeSession={closeSession}
          />
        ))}
      </div>
    </div>
  );
}

export default ClientListView;
