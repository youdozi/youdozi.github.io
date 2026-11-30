---
{
  "title": "Lancer un site web à 0 € par mois avec GitHub Pages, Cloudflare et une base de données gratuite",
  "description": "Choisissez un hébergement statique pour un blog, ou Workers avec D1 ou Neon pour enregistrer des données. Vérifiez les quotas gratuits et prévoyez les sauvegardes.",
  "language": "fr",
  "translationKey": "2026-12-01-free-hosting-zero-cost",
  "routeSlug": "2026-12-01-free-hosting-zero-cost",
  "kind": "post",
  "publishedAt": "2026-12-01T00:14:59+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "deployment",
    "hosting",
    "postgresql"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Les quotas gratuits ont été vérifiés dans la documentation officielle et les grilles tarifaires. L’exemple de traitement des réponses a été exécuté en local.",
  "reviewSources": [
    "https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages",
    "https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits",
    "https://developers.cloudflare.com/pages/platform/limits/",
    "https://developers.cloudflare.com/d1/",
    "https://developers.cloudflare.com/workers/platform/limits/",
    "https://developers.cloudflare.com/pages/functions/pricing/",
    "https://developers.cloudflare.com/d1/platform/pricing/",
    "https://developers.cloudflare.com/d1/platform/limits/",
    "https://neon.com/docs/introduction/plans",
    "https://neon.com/pricing",
    "https://developers.cloudflare.com/workers/configuration/secrets/",
    "https://developers.cloudflare.com/d1/best-practices/import-export-data/",
    "https://developers.cloudflare.com/pages/get-started/git-integration/"
  ]
}
---

Pour un blog personnel, un site de documentation ou un portfolio, **GitHub Pages ou Cloudflare Pages** suffit. Pour enregistrer des notes ou des favoris, envisagez **Cloudflare Pages + Workers Free + D1 Free**. Si l’application utilise déjà PostgreSQL, envisagez **Cloudflare Pages + Workers Free + Neon Free**.

En utilisant l’adresse fournie par l’hébergeur, vous économisez l’achat d’un nom de domaine. Une fois le quota gratuit de builds atteint, le prochain déploiement peut être retardé. Si l’API ou la base de données atteint sa limite, les enregistrements peuvent échouer même sur une application déjà en ligne.

| Configuration | À vérifier en premier |
| --- | --- |
| GitHub Pages ou Cloudflare Pages | Nombre de builds et conditions d’utilisation |
| Cloudflare Pages + Workers Free + D1 Free | Requêtes API et lignes lues ou écrites par jour |
| Cloudflare Pages + Workers Free + Neon Free | Requêtes API par jour, calcul et transfert de la base par mois |

**Les offres ont été vérifiées le 1er décembre 2026.** Les chiffres d’utilisation ci-dessous sont des exemples de calcul. Aucun nouveau déploiement cloud ni test de charge n’a été effectué.

## 1. Héberger un blog ou de la documentation en statique

Publiez les fichiers HTML, CSS et JavaScript générés par Astro ou Hugo. Pour publier un nouvel article, ajoutez-le à Git, puis redéployez le site. Cette solution ne nécessite pas de base de données. L’hébergeur fournit une adresse comme `username.github.io` ou `project.pages.dev`. Le service de build de Cloudflare Pages Free autorise 500 builds par mois. [Présentation de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Limites de Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/) · [Déploiement avec l’intégration Git](https://developers.cloudflare.com/pages/get-started/git-integration/)

GitHub Pages interdit d’héberger un commerce en ligne ou d’y exploiter une activité commerciale en ligne. Cette restriction vise aussi les sites dont l’objet principal est de faciliter des transactions commerciales ou de fournir un SaaS commercial. [Limites d’utilisation de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## 2. Enregistrer des notes avec Workers et D1

Pages sert l’interface statique. Le Worker traite `GET /api/notes` pour lire la liste et `POST /api/notes` pour enregistrer les notes dans D1, qui repose sur SQLite. Gardez l’interface accessible si l’API est en panne et distinguez l’échec du chargement de la liste d’un enregistrement impossible à confirmer. [Présentation de D1](https://developers.cloudflare.com/d1/)

Workers Free autorise 100 000 requêtes par compte et par jour. Les requêtes Pages Functions entrent dans le même quota, remis à zéro à minuit UTC (9 h en Corée). Un Worker qui dépasse cette limite renvoie l’erreur `1027`. [Limites de Workers](https://developers.cloudflare.com/workers/platform/limits/) · [Tarifs de Pages Functions](https://developers.cloudflare.com/pages/functions/pricing/)

D1 Free autorise 5 millions de lignes lues et 100 000 lignes écrites par compte et par jour. Le stockage est limité à 500 Mo par base et 5 Go par compte. Dès que l’un des quotas quotidiens est atteint, les requêtes D1 renvoient une erreur. À la limite de stockage, libérez de la place avant d’insérer des données. [Tarifs de D1](https://developers.cloudflare.com/d1/platform/pricing/) · [Limites de D1](https://developers.cloudflare.com/d1/platform/limits/)

Si la liste est demandée 1 000 fois par jour et que chaque requête lit en moyenne 5 000 lignes, le total atteint 5 millions de lignes par jour. Une requête qui renvoie 20 lignes peut en parcourir bien davantage. Comparez `meta.rows_read` pour la même requête avant et après avoir indexé la colonne de filtrage. Vérifiez dans `meta.rows_written` les écritures supplémentaires nécessaires à la mise à jour de l’index. [Indicateurs d’utilisation de D1](https://developers.cloudflare.com/d1/platform/pricing/)

![Après une réponse HTTP 201, l’interface confirme l’enregistrement. Avec une autre réponse ou une erreur réseau, l’enregistrement reste non confirmé.](/assets/img/architecture/free-hosting-zero-cost-fr.svg)

L’exemple montre comment l’interface traite la réponse. Il suppose que l’API renvoie HTTP 201 seulement après validation de l’écriture en base. Enregistrez le code dans `save-note.mjs` et exécutez `node save-note.mjs` avec Node.js 24. L’exemple simule les réponses HTTP 201 et 503 ainsi qu’une erreur réseau.

```javascript
async function saveNote(text, request = fetch) {
  try {
    const response = await request('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    return response.status === 201 ? 'saved' : 'unconfirmed';
  } catch {
    return 'unconfirmed';
  }
}

for (const status of [201, 503]) {
  console.log(await saveNote('Read the limits', async () => new Response(null, { status })));
}
console.log(await saveNote('Read the limits', async () => {
  throw new TypeError('Network error');
}));
```

Les résultats observés en local sont, dans l’ordre, `saved`, `unconfirmed` et `unconfirmed`.

## 3. Conserver PostgreSQL avec Workers et Neon

Pour garder vos migrations, requêtes et fonctions propres à PostgreSQL, hébergez la base chez Neon et connectez-vous depuis Workers. Stockez la chaîne de connexion dans un secret du Worker. [Secrets de Workers](https://developers.cloudflare.com/workers/configuration/secrets/)

Neon Free inclut par projet 100 CU-heures de calcul par mois, 1 Go de stockage PostgreSQL et 5 Go de transfert sur le réseau public par mois. Le stockage PostgreSQL est aussi limité à 20 Go par compte. Postgres, Object Storage et Neon Functions partagent le quota de transfert du projet. Une instance à 0,25 CU pendant 4 heures consomme 1 CU-heure. Elle se met en veille après 5 minutes d’inactivité. Vérifiez donc le délai de réponse de la première requête au réveil. Si le quota de calcul ou de transfert entraîne la suspension de l’instance, `pg_dump` peut aussi échouer à se connecter. [Offres et limites de Neon](https://neon.com/docs/introduction/plans) · [Tarifs de Neon](https://neon.com/pricing)

## Avant de déployer

- Vérifiez l’adresse fournie et l’offre gratuite choisie. Consultez le prix des domaines, de la messagerie et du stockage utilisés séparément.
- Mesurez les requêtes Workers et les lignes lues et écrites dans D1, ou le calcul et le transfert dans Neon. Affichez le succès uniquement après avoir confirmé l’enregistrement.
- Avant d’atteindre une limite, exportez D1 avec `wrangler d1 export` ou PostgreSQL avec `pg_dump`. Restaurez la sauvegarde dans un autre environnement et vérifiez les tables ainsi que des requêtes représentatives. Appuyez-vous sur la consommation réelle et la durée d’interruption acceptable pour décider quand migrer ou passer à une offre payante. [Exporter et importer dans D1](https://developers.cloudflare.com/d1/best-practices/import-export-data/) · [Conditions d’exportation de Neon](https://neon.com/docs/introduction/plans)

Commencez par un hébergement statique. Ajoutez une API et une base de données lorsque les visiteurs doivent enregistrer des données.

## À lire aussi

- [Comparer les plateformes de déploiement gratuites](/fr/posts/2026-11-28-free-deployment-guide/)
- [Créer une application de notes avec Cloudflare Workers et Neon](/fr/posts/2026-11-28-cloudflare-workers-neon-notes/)
