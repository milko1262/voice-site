import clsx from 'clsx';
import AnimatedLoader from 'icons/AnimatedLoader';

export default function StatusModal({ status }) {
  return (
    <div
      className={clsx(
        'flex flex-col items-center justify-center bg-secondary-200 py-12 px-16 shadow-md rounded-xl'
      )}
    >
      <AnimatedLoader />
      <p className="mt-4 text-xl text-white font-bold tracking-wide">
        {status}
      </p>
    </div>
  );
}
