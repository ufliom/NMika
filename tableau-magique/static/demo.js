/* Démo sans IA : un cours de SVT scénarisé, pour montrer le rendu (et tester sans clé). */
(function () {
  const STEPS = [
    {
      say: "Bonjour à tous, aujourd'hui on va parler de la photosynthèse, c'est-à-dire comment les plantes fabriquent elles-mêmes leur nourriture.",
      resp: {
        subject: "SVT", theme: "foret", new_page: false,
        page_title: "La photosynthèse", page_subtitle: "Chapitre 4 · La nutrition des plantes",
        operations: [
          { op: "add", id: "def-photosynthese", kind: "definition", title: "Photosynthèse", text: "Processus par lequel une plante fabrique sa matière organique grâce à l'énergie de la lumière.", items: [], image_query: "", formula: "" },
          { op: "add", id: "img-feuille", kind: "image", title: "La feuille, usine de la plante", text: "", items: [], image_query: "Photosynthèse", formula: "" },
        ],
      },
    },
    {
      say: "Pour ça la plante a besoin de trois ingrédients : de la lumière, de l'eau qu'elle puise par les racines, et du dioxyde de carbone qu'elle prend dans l'air.",
      resp: {
        operations: [
          { op: "add", id: "liste-ingredients", kind: "list", title: "Les 3 ingrédients", text: "", items: ["☀️ La lumière du Soleil", "💧 L'eau, puisée par les racines", "🌬️ Le CO₂, capté dans l'air"], image_query: "", formula: "" },
        ],
      },
    },
    {
      say: "Et en échange elle produit du glucose, un sucre, et elle rejette du dioxygène. On résume ça avec une équation bilan.",
      resp: {
        operations: [
          { op: "add", id: "eq-bilan", kind: "formula", title: "Équation bilan", text: "dioxyde de carbone + eau → glucose + dioxygène", items: [], image_query: "", formula: "6\\,\\mathrm{CO_2} + 6\\,\\mathrm{H_2O} \\xrightarrow{\\text{lumière}} \\mathrm{C_6H_{12}O_6} + 6\\,\\mathrm{O_2}" },
        ],
      },
    },
    {
      say: "Petit chiffre impressionnant : environ la moitié de l'oxygène de la planète vient du phytoplancton dans les océans, pas des forêts.",
      resp: {
        operations: [
          { op: "add", id: "fact-oxygene", kind: "fact", title: "50 %", text: "de l'oxygène de la planète est produit par le phytoplancton des océans.", items: [], image_query: "", formula: "" },
        ],
      },
    },
    {
      say: "Attention, beaucoup d'élèves pensent que les plantes ne respirent pas. C'est faux : elles respirent jour et nuit, comme nous.",
      resp: {
        operations: [
          { op: "add", id: "piege-respiration", kind: "warning", title: "Les plantes respirent aussi", text: "Jour et nuit, elles consomment du dioxygène. La photosynthèse, elle, n'a lieu qu'à la lumière.", items: [], image_query: "", formula: "" },
          { op: "add", id: "retenir", kind: "remember", title: "", text: "La photosynthèse transforme l'énergie lumineuse en énergie chimique : CO₂ + eau → glucose + O₂.", items: [], image_query: "", formula: "" },
        ],
      },
    },
    {
      say: "Bon, passons à la deuxième partie : où est-ce que ça se passe exactement dans la cellule ? Dans un petit organite, le chloroplaste.",
      resp: {
        new_page: true, page_title: "Le chloroplaste", page_subtitle: "Partie 2 · Où se fait la photosynthèse ?",
        operations: [
          { op: "add", id: "img-chloroplaste", kind: "image", title: "Chloroplastes vus au microscope", text: "", items: [], image_query: "Chloroplaste", formula: "" },
          { op: "add", id: "def-chloroplaste", kind: "definition", title: "Chloroplaste", text: "Organite des cellules végétales qui contient la chlorophylle, le pigment qui capte la lumière.", items: [], image_query: "", formula: "" },
        ],
      },
    },
    {
      say: "Et au passage, si les feuilles sont vertes, c'est parce que la chlorophylle absorbe le rouge et le bleu, et renvoie le vert.",
      resp: {
        operations: [
          { op: "add", id: "pourquoi-vert", kind: "key_point", title: "Pourquoi le vert ?", text: "La chlorophylle absorbe le rouge et le bleu de la lumière, et renvoie le vert vers nos yeux.", items: [], image_query: "", formula: "" },
        ],
      },
    },
    {
      say: "On a compris tout ça petit à petit : Van Helmont en 1648, Priestley en 1771 qui montre que les plantes réparent l'air, puis Ingenhousz en 1779 qui prouve que la lumière est indispensable.",
      resp: {
        operations: [
          { op: "add", id: "frise-decouverte", kind: "timeline", title: "Une découverte en trois étapes", text: "", items: ["1648 | Van Helmont : la plante ne grossit pas grâce au sol", "1771 | Priestley : les plantes « réparent » l'air", "1779 | Ingenhousz : la lumière est indispensable"], image_query: "", formula: "" },
        ],
      },
    },
  ];

  function base(resp) {
    return Object.assign({ subject: "", theme: "", new_page: false, page_title: "", page_subtitle: "", operations: [] }, resp);
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // hooks : { caption(text, interim), thinking(on), apply(resp), shouldStop() }
  async function play(hooks) {
    for (const step of STEPS) {
      const ws = step.say.split(" ");
      for (let i = 1; i <= ws.length; i++) {
        if (hooks.shouldStop()) return;
        hooks.caption(ws.slice(0, i).join(" "), true);
        await sleep(85);
      }
      hooks.caption(step.say, false);
      hooks.thinking(true);
      await sleep(850);
      if (hooks.shouldStop()) return;
      hooks.thinking(false);
      hooks.apply(base(step.resp));
      await sleep(2600);
    }
  }

  window.TMDemo = { play };
})();
