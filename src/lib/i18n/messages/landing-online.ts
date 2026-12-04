// The landing's claims as they are true online (KHEDMA_HOSTED=1): an account, data in Frankfurt, deletable.
// Applied over t.landing2 on the server only (lib/i18n/server.ts). Same keys as landing.ts.
export const LANDING_ONLINE = {
  en: {
    hero: {
      lede: "Khedma gathers internship, PFE and junior offers, scores each one against your CV, tailors your application and coaches you for the interview. Free, with a private account; with your own AI key, the posting and the parts of your CV a task needs are sent to the AI.",
      proof: ["Free", "Private account", "Offline mode", "French · English"],
    },
    privacy: {
      kicker: "Private by account",
      title: "Your data belongs to your account only.",
      lede: "Each account has its own database, stored by Turso in Frankfurt (EU). No ads, no tracker. Deleting your account erases its database.",
      staysTitle: "What your account holds",
      staysFile: "In your own database, deleted with the account",
      netText: "The job pages and feeds you ask Khedma to fetch, Turso (where your data is stored), and the AI requests when you set a key.",
      diagram: { laptop: "Your browser", db: "Your database", local: "khedma-nu.vercel.app" },
    },
    faq: {
      free: { q: "Is it free?", a: "Yes. No subscription, no ads. Online you create a free account; the source code is on GitHub if you prefer to run it on your own computer." },
      data: {
        q: "Where does my data go?",
        a: "Into a database of your own, stored by Turso in Frankfurt (EU), that only your account opens. You can export it from Settings at any time, and deleting the account erases it. With an AI key, the posting and the parts of your CV a task needs are sent to the AI.",
      },
    },
    cta: { text: "Create a free account, add your CV, and the first scan brings offers for the roles your CV shows." },
  },
  fr: {
    hero: {
      lede: "Khedma rassemble les offres de stage, de PFE et de premier emploi, les note face à votre CV, adapte votre candidature et vous prépare à l'entretien. Gratuit, avec un compte privé ; avec votre propre clé IA, l'offre et les parties de votre CV utiles à une tâche sont envoyées à l'IA.",
      proof: ["Gratuit", "Compte privé", "Mode hors ligne", "Français · English"],
    },
    privacy: {
      kicker: "Privé par compte",
      title: "Vos données n'appartiennent qu'à votre compte.",
      lede: "Chaque compte a sa propre base de données, hébergée par Turso à Francfort (UE). Pas de publicité, pas de traceur. Supprimer votre compte efface sa base.",
      staysTitle: "Ce que contient votre compte",
      staysFile: "Dans votre propre base, supprimée avec le compte",
      netText: "Les pages d'offres et les flux que vous demandez à Khedma de lire, Turso (où vos données sont stockées), et les requêtes IA si vous ajoutez une clé.",
      diagram: { laptop: "Votre navigateur", db: "Votre base", local: "khedma-nu.vercel.app" },
    },
    faq: {
      free: { q: "C'est gratuit ?", a: "Oui. Pas d'abonnement, pas de publicité. En ligne, vous créez un compte gratuit ; le code source est sur GitHub si vous préférez le lancer sur votre ordinateur." },
      data: {
        q: "Où vont mes données ?",
        a: "Dans une base de données à vous, hébergée par Turso à Francfort (UE), que seul votre compte ouvre. Vous pouvez l'exporter depuis Réglages à tout moment, et supprimer le compte l'efface. Avec une clé IA, l'offre et les parties de votre CV utiles à une tâche sont envoyées à l'IA.",
      },
    },
    cta: { text: "Créez un compte gratuit, ajoutez votre CV, et le premier scan apporte des offres pour les postes que montre votre CV." },
  },
};
