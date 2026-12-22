/* Textes d'entraînement : indices, exercices, missions réelles. */
(function (root) {
const T = {};
T.indices = {
  tuto: ["Respecte son temps : dis en une phrase pourquoi tu appelles, et que tu ne vends rien.", "Pose une question ouverte sur ce qui se passe quand il ne peut pas répondre.", "Demande-lui un exemple récent. Les gens racontent plus facilement une histoire qu'un problème."],
  appel: ["Dis qui tu es, pourquoi tu appelles, et combien de temps ça prend.", "Avant de parler de ton offre, demande comment il fait aujourd'hui.", "S'il semble concerné, propose un rendez-vous court. Une demande simple suffit."],
  visite: ["Demande d'abord si le moment est bon.", "Intéresse-toi à ce que tu vois autour de toi, puis pose une question sur son quotidien.", "Propose de revenir à un moment calme plutôt que de tout expliquer debout."],
  rdv: ["Commence par des questions. Ton offre peut attendre la moitié du rendez-vous.", "Cherche le coût du problème : du temps, de l'argent, du stress ?", "Reformule ce que tu as compris, puis demande s'il veut recevoir un devis."],
  nego: ["Accueille l'objection avant d'y répondre : « Je comprends. Qu'est-ce qui vous gêne exactement ? »", "Si tu baisses ton prix, enlève quelque chose en échange.", "Quand le doute est levé, demande clairement : « On part là-dessus ? »"],
  extra: ["Tu n'es pas obligé de répondre oui tout de suite.", "Relis ce que ton devis exclut, et dis-le simplement.", "« C'est possible, ce serait tant en plus. » Puis laisse le silence faire son travail."],
  mecontent: ["Ne te justifie pas d'abord. Demande ce qui s'est passé pour lui.", "Reconnais ta part, précisément.", "Propose une seule solution, avec une date que tu peux tenir."],
  impaye: ["Tu ne demandes pas une faveur : le travail est fait.", "Cite le montant et la date prévue, sans t'excuser.", "Demande une date précise, puis dis que tu la confirmes par écrit."],
  suite: ["Demande d'abord si tout se passe bien.", "Demande une seule chose : un avis, ou un nom.", "Sois précis : « Est-ce que vous connaissez quelqu'un qui a le même souci ? »"]
};
T.exos = {
  ecoute: ["Une fleuriste te dit : « En ce moment, c'est la course, je n'ai le temps de rien. » Réponds sans parler de ton offre.", "Un garagiste te dit : « Bof, ça marche comme ça depuis vingt ans. » Pose une seule question.", "Un client t'explique longuement ses soucis. Reformule en une phrase : il perd des commandes le samedi parce qu'il est seul."],
  clarte: ["On te demande : « Vous faites quoi, au juste ? » Réponds en vingt mots maximum.", "Un client dit : « Je n'ai rien compris à votre truc. » Réexplique avec une image de tous les jours.", "Écris les deux premières phrases d'un appel à quelqu'un de pressé."],
  prix: ["Le client demande : « Et ça coûte combien ? » Annonce ton prix sans t'excuser.", "Le client dit : « Votre concurrent est 30 % moins cher. » Réponds sans baisser ton prix.", "Le client veut 20 % de remise. Propose une contrepartie."],
  objections: ["« Je n'ai pas le temps de m'occuper de ça. » Réponds.", "« J'ai déjà essayé, ça n'a pas marché. » Réponds.", "« Il faut que j'en parle à mon associé. » Réponds."],
  suite: ["Le rendez-vous s'est bien passé, un silence s'installe. Que dis-tu ?", "« Envoyez-moi un mail, je regarderai. » Obtiens une étape plus précise.", "Écris une relance de devis en trois phrases, sans culpabiliser le client."],
  honnetete: ["Le client demande : « Vous avez déjà beaucoup de clients ? » Tu débutes. Réponds.", "Tu vas livrer avec deux jours de retard. Préviens le client.", "Le client attend quelque chose que tu ne sais pas faire. Réponds."]
};
T.missions = [
  "Demande à une personne que tu connais ce qui l'agace le plus dans son travail. Écoute cinq minutes sans rien proposer.",
  "Entre dans un commerce et pose une vraie question sur son activité.",
  "Dis ton offre à voix haute, en vingt mots, devant un miroir ou à un proche.",
  "Écris à un professionnel pour lui demander dix minutes de son expérience.",
  "Appelle un commerce pour demander une simple information. Le but est de décrocher le téléphone.",
  "Parle à deux personnes qui pourraient avoir besoin de ton offre. Ne vends rien.",
  "Annonce un prix à voix haute, sans ajouter un mot après.",
  "Propose un petit service payant, même à 20 €, à quelqu'un que tu connais.",
  "Demande à quelqu'un ce qu'il a compris de ton offre. Note ses mots exacts.",
  "Relance une personne qui ne t'a pas répondu, en deux phrases.",
  "Contacte trois vrais prospects. Un non compte autant qu'un oui.",
  "Prends rendez-vous avec un conseiller à la création d'entreprise (BGE, CCI ou CMA).",
  "Écris un vrai devis pour une vraie personne, et envoie-le."
];
root.T = T; if (typeof module !== 'undefined') module.exports = T;
})(typeof window !== 'undefined' ? window : globalThis);
