import { Fish } from 'lucide-react';

export function App() {
  return (
    <main className="min-h-dvh bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex items-center justify-center p-4">
      <section className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-6 text-center space-y-3">
        <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-700 text-amber-400 shadow-sm">
          <Fish className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-teal-800 dark:text-teal-300">
          Fish&amp;Split
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Учёт и справедливое распределение трат на рыбацких вылазках
        </p>
      </section>
    </main>
  );
}

export default App;
