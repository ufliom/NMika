/* Démo sans IA : un cours de SVT scénarisé, pour montrer le rendu (et tester sans clé). */
(function () {
  const STEPS = [
    {
      "say": "Bonjour à tous, aujourd'hui on va parler de la photosynthèse, c'est-à-dire comment les plantes fabriquent elles-mêmes leur nourriture.",
      "resp": {
        "subject": "SVT",
        "theme": "foret",
        "new_page": false,
        "layout": "titre",
        "page_title": "La photosynthèse",
        "page_subtitle": "Chapitre 4 · La nutrition des plantes",
        "operations": [
          {
            "op": "add",
            "id": "img-feuille",
            "kind": "image",
            "title": "La feuille, usine de la plante",
            "text": "",
            "items": [],
            "image_query": "Photosynthèse",
            "formula": "",
            "icon": "🌿"
          },
          {
            "op": "add",
            "id": "def-photosynthese",
            "kind": "definition",
            "title": "Photosynthèse",
            "text": "Processus par lequel une plante fabrique sa matière organique grâce à l'énergie de la lumière.",
            "items": [],
            "image_query": "",
            "formula": "",
            "icon": ""
          }
        ]
      }
    },
    {
      "say": "Pour ça la plante a besoin de trois ingrédients : de la lumière, de l'eau qu'elle puise par les racines, et du dioxyde de carbone qu'elle prend dans l'air. Et elle produit du glucose et du dioxygène.",
      "resp": {
        "new_page": true,
        "layout": "focus",
        "page_title": "La recette de la plante",
        "page_subtitle": "Partie 1 · Ce qui entre, ce qui sort",
        "operations": [
          {
            "op": "add",
            "id": "eq-bilan",
            "kind": "formula",
            "title": "Équation bilan",
            "text": "dioxyde de carbone + eau → glucose + dioxygène",
            "items": [],
            "image_query": "",
            "formula": "6\\,\\mathrm{CO_2} + 6\\,\\mathrm{H_2O} \\xrightarrow{\\text{lumière}} \\mathrm{C_6H_{12}O_6} + 6\\,\\mathrm{O_2}",
            "icon": ""
          },
          {
            "op": "add",
            "id": "liste-ingredients",
            "kind": "list",
            "title": "Les 3 ingrédients",
            "text": "",
            "items": [
              "La lumière du Soleil",
              "L'eau, puisée par les racines",
              "Le CO₂, capté dans l'air"
            ],
            "image_query": "",
            "formula": "",
            "icon": ""
          }
        ]
      }
    },
    {
      "say": "Petit chiffre impressionnant : environ la moitié de l'oxygène de la planète vient du phytoplancton dans les océans, pas des forêts.",
      "resp": {
        "operations": [
          {
            "op": "add",
            "id": "fact-oxygene",
            "kind": "fact",
            "title": "50 %",
            "text": "de l'oxygène de la planète est produit par le phytoplancton des océans.",
            "items": [],
            "image_query": "",
            "formula": "",
            "icon": ""
          }
        ]
      }
    },
    {
      "say": "Attention, beaucoup d'élèves pensent que les plantes ne respirent pas. C'est faux : elles respirent jour et nuit, comme nous.",
      "resp": {
        "operations": [
          {
            "op": "add",
            "id": "piege-respiration",
            "kind": "warning",
            "title": "Les plantes respirent aussi",
            "text": "Jour et nuit, elles consomment du dioxygène. La photosynthèse, elle, n'a lieu qu'à la lumière.",
            "items": [],
            "image_query": "",
            "formula": "",
            "icon": ""
          }
        ]
      }
    },
    {
      "say": "Maintenant je vais vous montrer un schéma qui résume comment ça se passe, étape par étape, dans la feuille.",
      "resp": {
        "new_page": true,
        "layout": "schema",
        "page_title": "Étape par étape",
        "page_subtitle": "Partie 2 · Le fonctionnement de la feuille",
        "operations": [
          {
            "op": "add",
            "id": "schema-photo",
            "kind": "diagram",
            "title": "Ce qui se passe dans la feuille",
            "text": "",
            "items": [
              "Lumière | captée par la chlorophylle",
              "Eau + CO₂ | absorbés par la plante",
              "Chloroplaste | assemble le glucose",
              "Dioxygène | rejeté dans l'air"
            ],
            "image_query": "",
            "formula": "",
            "icon": "🍃"
          },
          {
            "op": "add",
            "id": "retenir",
            "kind": "remember",
            "title": "",
            "text": "La photosynthèse transforme l'énergie lumineuse en énergie chimique : CO₂ + eau → glucose + O₂.",
            "items": [],
            "image_query": "",
            "formula": "",
            "icon": ""
          }
        ]
      }
    },
    {
      "say": "Tout ça se passe dans un petit organite, le chloroplaste. Si les feuilles sont vertes, c'est parce que la chlorophylle absorbe le rouge et le bleu, et renvoie le vert.",
      "resp": {
        "new_page": true,
        "layout": "focus",
        "page_title": "Le chloroplaste",
        "page_subtitle": "Partie 3 · Où se fait la photosynthèse ?",
        "operations": [
          {
            "op": "add",
            "id": "img-chloroplaste",
            "kind": "image",
            "title": "Chloroplastes vus au microscope",
            "text": "",
            "items": [],
            "image_query": "Chloroplaste",
            "formula": "",
            "icon": "🔬"
          },
          {
            "op": "add",
            "id": "def-chloroplaste",
            "kind": "definition",
            "title": "Chloroplaste",
            "text": "Organite des cellules végétales qui contient la chlorophylle, le pigment qui capte la lumière.",
            "items": [],
            "image_query": "",
            "formula": "",
            "icon": ""
          },
          {
            "op": "add",
            "id": "pourquoi-vert",
            "kind": "key_point",
            "title": "Pourquoi le vert ?",
            "text": "La chlorophylle absorbe le rouge et le bleu, et renvoie le vert vers nos yeux.",
            "items": [],
            "image_query": "",
            "formula": "",
            "icon": ""
          }
        ]
      }
    },
    {
      "say": "On a compris tout ça petit à petit : Van Helmont en 1648, Priestley en 1771 qui montre que les plantes réparent l'air, puis Ingenhousz en 1779 qui prouve que la lumière est indispensable.",
      "resp": {
        "new_page": true,
        "layout": "grille",
        "page_title": "Une longue découverte",
        "page_subtitle": "Partie 4 · Un peu d'histoire des sciences",
        "operations": [
          {
            "op": "add",
            "id": "frise-decouverte",
            "kind": "timeline",
            "title": "Trois étapes clés",
            "text": "",
            "items": [
              "1648 | Van Helmont : la plante ne grossit pas grâce au sol",
              "1771 | Priestley : les plantes « réparent » l'air",
              "1779 | Ingenhousz : la lumière est indispensable"
            ],
            "image_query": "",
            "formula": "",
            "icon": ""
          }
        ]
      }
    },
    {
      "say": "Et pour finir en beauté, passe le tableau en mode nuit avec un fond aurore.",
      "resp": {
        "mode": "nuit",
        "background": "aurore",
        "operations": []
      }
    }
  ];

  function base(resp) {
    return Object.assign({ subject: "", theme: "", new_page: false, page_title: "", page_subtitle: "", layout: "", mode: "", background: "", command: "", operations: [] }, resp);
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
      await sleep(step.resp.new_page ? 3600 : 2600);
    }
  }

  window.TMDemo = { play };
})();
