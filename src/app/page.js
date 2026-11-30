import Link from "next/link";
import { ArrowDown, ArrowRight, CalendarDays, Check, Clock3, CreditCard, MapPin, Search, Sparkles } from "lucide-react";
import Brand from "@/components/Brand";

export const metadata = {
  title: "Calma Workspace | Trouvez votre espace de travail",
  description:
    "Découvrez Calma Workspace : recherchez, réservez et gérez simplement vos espaces de travail.",
};

const benefits = [
  {
    icon: Search,
    title: "Trouvez le bon espace",
    description: "Repérez en quelques instants une salle adaptée à votre besoin et à votre équipe.",
  },
  {
    icon: CalendarDays,
    title: "Réservez en confiance",
    description: "Consultez les disponibilités et retrouvez vos réservations au même endroit.",
  },
  {
    icon: CreditCard,
    title: "Suivez simplement",
    description: "Parcourez les étapes de réservation et gardez vos informations à portée de main.",
  },
];

const steps = [
  ["01", "Recherchez", "Explorez les salles disponibles selon vos besoins."],
  ["02", "Réservez", "Choisissez votre créneau et confirmez votre demande."],
  ["03", "Profitez", "Retrouvez votre réservation et son suivi dans votre espace."],
];

export default function Home() {
  return (
    <main className="overflow-hidden bg-[#f7f8f4] text-[#1f3128]">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
        <Brand />
        <nav aria-label="Navigation principale" className="hidden items-center gap-8 text-sm font-medium text-[#64746a] md:flex">
          <a className="transition hover:text-[#245641]" href="#avantages">Les avantages</a>
          <a className="transition hover:text-[#245641]" href="#fonctionnement">Comment ça marche</a>
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <Link href="/login" className="rounded-full px-3 py-2.5 text-sm font-semibold text-[#355b48] transition hover:bg-[#eaf0e9] sm:px-4">Connexion</Link>
          <Link href="/register" className="rounded-full bg-[#285c45] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1f4d39] sm:px-5">Créer un compte</Link>
        </div>
      </header>

      <section className="relative mx-auto grid w-full max-w-7xl items-center gap-12 px-5 pb-20 pt-12 sm:px-8 sm:pb-28 sm:pt-16 lg:grid-cols-[1.03fr_0.97fr] lg:gap-16 lg:px-12 lg:pb-32 lg:pt-20">
        <div className="relative z-10 max-w-2xl">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#dbe5dc] bg-white/80 px-3.5 py-2 text-xs font-semibold tracking-wide text-[#456a55] shadow-sm sm:text-sm">
            <Sparkles size={15} aria-hidden="true" />
            VOTRE ESPACE, À VOTRE RYTHME
          </div>
          <h1 className="max-w-2xl text-[2.75rem] font-semibold leading-[1.08] tracking-[-0.055em] sm:text-6xl lg:text-[4.5rem]">
            Le bon espace pour <span className="text-[#568369]">faire avancer</span> vos idées.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-[#65746a] sm:text-lg sm:leading-8">
            Calma Workspace vous aide à trouver et réserver simplement un espace de travail adapté à votre journée.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href="/rooms" className="group inline-flex items-center justify-center gap-3 rounded-full bg-[#285c45] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_8px_22px_rgba(40,92,69,0.18)] transition hover:-translate-y-0.5 hover:bg-[#1f4d39]">
              Découvrir les espaces <ArrowRight size={17} className="transition group-hover:translate-x-1" aria-hidden="true" />
            </Link>
            <Link href="/register" className="inline-flex items-center justify-center rounded-full border border-[#d9e2d9] bg-white/70 px-6 py-3.5 text-sm font-semibold text-[#355b48] transition hover:bg-white">Commencer gratuitement</Link>
          </div>
          <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs font-medium text-[#718077] sm:text-sm">
            <span className="inline-flex items-center gap-2"><Check size={15} className="text-[#568369]" aria-hidden="true" /> Recherche simple</span>
            <span className="inline-flex items-center gap-2"><Check size={15} className="text-[#568369]" aria-hidden="true" /> Réservation centralisée</span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-xl lg:max-w-none">
          <div aria-hidden="true" className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#dce9dc] blur-3xl sm:h-64 sm:w-64" />
          <div aria-hidden="true" className="absolute -bottom-10 -left-8 h-44 w-44 rounded-full bg-[#eee7d8] blur-3xl" />
          <div className="relative rounded-[2rem] border border-white/80 bg-[#e8eee6] p-3 shadow-[0_30px_80px_rgba(37,69,51,0.13)] sm:rounded-[2.5rem] sm:p-5">
            <div className="relative min-h-[400px] overflow-hidden rounded-[1.5rem] bg-[#dce7da] p-5 sm:min-h-[490px] sm:rounded-[2rem] sm:p-8">
              <div aria-hidden="true" className="absolute inset-0 opacity-60" style={{ backgroundImage: "radial-gradient(#a7bba7 0.8px, transparent 0.8px)", backgroundSize: "18px 18px" }} />
              <div className="absolute -right-16 -top-12 h-72 w-72 rounded-full border border-white/50 sm:h-96 sm:w-96" />
              <div className="absolute -right-5 top-0 h-72 w-72 rounded-full border border-white/40 sm:h-96 sm:w-96" />
              <div className="relative z-10 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#718477]">Votre journée, en mieux</p>
                  <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#253c2e] sm:text-2xl">Un espace qui vous ressemble</h2>
                </div>
                <span className="grid h-10 w-10 place-items-center rounded-full bg-white/80 text-[#4f795c] shadow-sm"><CalendarDays size={18} aria-hidden="true" /></span>
              </div>

              <div className="absolute left-5 top-32 h-[245px] w-[calc(100%-2.5rem)] rounded-[1.35rem] border border-white/70 bg-white/90 p-4 shadow-[0_18px_45px_rgba(40,64,45,0.12)] backdrop-blur sm:left-8 sm:top-40 sm:h-[285px] sm:w-[min(78%,390px)] sm:p-5">
                <div className="flex items-center justify-between border-b border-[#edf0eb] pb-4">
                  <div><p className="text-xs font-medium text-[#839087]">APERÇU DU PLANNING</p><p className="mt-1 text-sm font-semibold text-[#2b3f32]">Une journée productive</p></div>
                  <span className="rounded-full bg-[#edf4ed] px-2.5 py-1 text-[10px] font-semibold text-[#4c7659]">Aujourd’hui</span>
                </div>
                <div className="mt-3 space-y-2.5">
                  <div className="flex items-center gap-3 rounded-xl bg-[#f8f9f6] p-3"><span className="text-[11px] font-semibold text-[#87948a]">09:00</span><div className="h-9 flex-1 rounded-lg border-l-[3px] border-[#79a184] bg-[#edf4ed] px-3 py-1.5"><p className="text-xs font-semibold text-[#3d6248]">Réunion d’équipe</p><p className="text-[10px] text-[#819086]">Salle Atelier · 4 personnes</p></div></div>
                  <div className="flex items-center gap-3 rounded-xl bg-[#f8f9f6] p-3"><span className="text-[11px] font-semibold text-[#87948a]">11:30</span><div className="h-9 flex-1 rounded-lg border-l-[3px] border-[#c1a875] bg-[#f5f1e8] px-3 py-1.5"><p className="text-xs font-semibold text-[#796741]">Session de travail</p><p className="text-[10px] text-[#93866e]">Espace Calme · 1 personne</p></div></div>
                  <div className="flex items-center gap-3 rounded-xl bg-[#f8f9f6] p-3"><span className="text-[11px] font-semibold text-[#87948a]">14:00</span><div className="h-9 flex-1 rounded-lg border-l-[3px] border-[#8b9cba] bg-[#eef1f6] px-3 py-1.5"><p className="text-xs font-semibold text-[#53637c]">Point projet</p><p className="text-[10px] text-[#808b9c]">Salle Horizon · 6 personnes</p></div></div>
                </div>
              </div>

              <div className="absolute bottom-5 right-4 z-20 flex items-center gap-3 rounded-2xl border border-white/80 bg-white px-4 py-3 shadow-[0_12px_32px_rgba(40,64,45,0.14)] sm:bottom-8 sm:right-6 sm:px-5 sm:py-4">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#edf4ed] text-[#568369]"><MapPin size={19} aria-hidden="true" /></span>
                <div><p className="text-[10px] font-medium uppercase tracking-wide text-[#89958c]">Tout commence ici</p><p className="mt-0.5 text-sm font-semibold text-[#304537]">Trouvez votre prochain espace</p></div>
              </div>
              <div aria-hidden="true" className="absolute bottom-9 left-6 z-10 hidden h-12 w-12 items-center justify-center rounded-full bg-[#c4d8c5] text-[#52765b] sm:flex"><Clock3 size={19} /></div>
            </div>
          </div>
        </div>
      </section>

      <section id="avantages" className="border-y border-[#e8ebe4] bg-white/75 px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#6f9078]">Pensé pour vos journées</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Votre espace de travail, sans complication.</h2>
            <p className="mt-4 leading-7 text-[#69776d]">Des premières recherches au suivi de vos réservations, Calma Workspace rassemble les étapes essentielles dans une expérience claire.</p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {benefits.map(({ icon: Icon, title, description }) => (
              <article key={title} className="rounded-2xl border border-[#e8ece6] bg-[#fbfcf9] p-6 sm:p-7">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#eaf2e9] text-[#4e795a]"><Icon size={20} aria-hidden="true" /></span>
                <h3 className="mt-5 text-lg font-semibold tracking-tight">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#6e7b71]">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="fonctionnement" className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20 lg:px-12">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#6f9078]">En quelques étapes</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">De l’idée à l’espace réservé.</h2>
          <p className="mt-4 max-w-md leading-7 text-[#69776d]">Un parcours lisible pour consacrer votre énergie à ce qui compte vraiment.</p>
          <Link href="/rooms" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#356449] hover:text-[#1f4d39]">Explorer les espaces <ArrowDown size={16} className="-rotate-90" aria-hidden="true" /></Link>
        </div>
        <div className="divide-y divide-[#e4e9e1]">
          {steps.map(([number, title, description]) => (
            <div key={number} className="flex gap-5 py-5 first:pt-0 last:pb-0 sm:gap-7 sm:py-6">
              <span className="pt-1 text-xs font-bold tracking-widest text-[#8aa08d]">{number}</span>
              <div><h3 className="text-lg font-semibold">{title}</h3><p className="mt-1 text-sm leading-6 text-[#6e7b71]">{description}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section className="px-5 pb-16 sm:px-8 sm:pb-20 lg:px-12">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-7 rounded-[1.75rem] bg-[#285c45] px-6 py-9 text-white sm:rounded-[2rem] sm:px-10 sm:py-12 lg:flex-row lg:items-center lg:px-14">
          <div><p className="text-xs font-semibold uppercase tracking-[0.17em] text-[#c5d8c7]">Votre prochaine journée commence ici</p><h2 className="mt-3 max-w-2xl text-2xl font-semibold tracking-[-0.035em] sm:text-3xl">Prêt à trouver l’espace qui vous convient ?</h2></div>
          <Link href="/register" className="inline-flex shrink-0 items-center gap-3 rounded-full bg-white px-5 py-3.5 text-sm font-semibold text-[#285c45] transition hover:bg-[#eef4ed]">Créer mon compte <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
      </section>

      <footer className="border-t border-[#e8ebe4] px-5 py-6 sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 sm:flex-row">
          <Brand />
          <p className="text-xs text-[#829087]">© {new Date().getFullYear()} Calma Workspace. Tous droits réservés.</p>
          <Link href="/login" className="text-xs font-semibold text-[#55745e] hover:text-[#285c45]">Accéder à mon espace</Link>
        </div>
      </footer>
    </main>
  );
}
