---
{
  "title": "Premiers pas avec AWS Amplify Gen 3 — Déployer une app React depuis GitHub",
  "description": "Connectez une app React et Vite sur GitHub à Amplify Gen 3, puis vérifiez les fichiers générés, le routage dans le navigateur et les limites de l’offre Basic.",
  "language": "fr",
  "translationKey": "2026-12-08-aws-amplify-gen3-guide",
  "routeSlug": "2026-12-08-aws-amplify-gen3-guide",
  "kind": "post",
  "publishedAt": "2026-12-08T13:08:22+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "aws",
    "deployment",
    "react",
    "vite"
  ],
  "reviewedAt": "2026-12-08",
  "reviewStatus": "source-audited",
  "reviewScope": "J’ai consulté la documentation officielle d’AWS et lancé le build d’un exemple React en local avec Node.js 24.13.0 et Vite 8.4.1. Je n’ai effectué ni déploiement depuis la console ni redéploiement déclenché par un push sur GitHub dans un compte AWS.",
  "reviewSources": [
    "https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/",
    "https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html",
    "https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html",
    "https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy",
    "https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa",
    "https://aws.amazon.com/amplify/pricing/",
    "https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html"
  ]
}
---

Dans une app React, la commande `npm run build` génère les fichiers HTML, JavaScript et CSS dont le navigateur a besoin. Une fois votre dépôt GitHub connecté à AWS Amplify, le service peut se charger du build et du déploiement. Commencez par une app React créée avec Vite et vérifiez que les modifications poussées sur `main` apparaissent à l’URL publique.

AWS a annoncé **Amplify Gen 3** le 30 novembre 2026. Le service permet d’ajouter PostgreSQL, une API de données et l’authentification des utilisateurs à l’hébergement web. Ce guide couvre uniquement le déploiement du frontend d’une app React et Vite placée à la racine du dépôt. [Annonce officielle d’AWS](https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/)

## 1. Vérifier en local les fichiers à déployer

Vous avez besoin d’un compte AWS et d’un dépôt GitHub. Commitez `package.json` et `package-lock.json` à la racine du dépôt, puis lancez le build depuis ce répertoire.

![Code source React et Vite → Build en local et sur Amplify → Fichier dist/index.html → Déploiement sur une URL publique](/assets/img/architecture/amplify-gen3-deploy-fr.svg)

Lancez d’abord le build React et Vite en local pour vérifier les fichiers générés. Amplify relance le build à partir de la branche `main` connectée et déploie le résultat sur une URL publique.

```bash
npm ci
npm run build
test -f dist/index.html && echo "dist/index.html"
```

Par défaut, Vite écrit les fichiers générés dans `dist`. Si votre projet modifie `build.outDir`, utilisez le chemin de sortie réel. Amplify déploie les fichiers de ce dossier. Repérer `index.html` en local vous indique donc le chemin à utiliser. [Guide AWS de création et de déploiement d’une app](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

## 2. Connecter le dépôt GitHub et déployer l’app

1. Dans la **console Amplify Gen 3**, choisissez **Deploy from GitHub**.
2. Sur l’écran d’installation de la GitHub App, sélectionnez **Only select repositories** et choisissez le dépôt à déployer.
3. Sélectionnez le dépôt et `main` comme branche de production, puis renseignez **App name**. Si l’app est à la racine du dépôt, laissez **Root directory** sur `./`.
4. Vérifiez le framework détecté et les paramètres du build. Dans cet exemple, utilisez `npm ci` pour l’installation, `npm run build` pour le build et `dist` comme dossier de sortie. Cliquez sur **Create and Deploy**.
5. Une fois le déploiement terminé, ouvrez l’URL affichée dans la console et vérifiez la page d’accueil. Modifiez un texte de cette page et poussez la modification sur `main`. Si le nouveau déploiement affiche le texte modifié, la connexion à GitHub fonctionne. [Déployer depuis GitHub](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

Quand vous cherchez la documentation sur les fichiers de configuration, vérifiez le produit utilisé dans la console. **Gen 3** utilise `amplify.jsonc` pour les paramètres du dépôt. Le service **Amplify Hosting** historique utilise `amplify.yml` pour les paramètres de build. Pour définir le dossier de sortie dans Gen 3, indiquez son chemin réel dans `deploy.output_directory`. [Comparaison de Gen 3 et d’Amplify Hosting](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html) · [Référence de configuration de Gen 3](https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy)

## 3. L’accueil s’affiche, mais recharger `/settings` renvoie une erreur 404

Avec React Router, le navigateur résout le chemin `/settings` après le chargement de l’app. Un lien dans l’app peut fonctionner. Si vous saisissez `/settings` directement dans la barre d’adresse ou rechargez la page, le navigateur demande ce chemin au serveur. En l’absence de fichier correspondant, le serveur peut renvoyer une erreur 404.

Si votre app gère le routage dans le navigateur, ajoutez `"spa_fallback": "/index.html"` à la racine de `amplify.jsonc`. Remplacez `react-demo` ci-dessous par le nom saisi dans la console.

```json
{
  "name": "react-demo",
  "deploy": {
    "install": "npm ci",
    "build": "npm run build",
    "output_directory": "dist"
  },
  "spa_fallback": "/index.html"
}
```

Après un nouveau déploiement, **ouvrez `/settings` directement depuis la barre d’adresse et rechargez la page**. Si vous vérifiez seulement l’accueil et les liens internes, vous risquez de passer à côté de ce problème. [Routage d’une SPA dans la documentation AWS](https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa)

## Points à vérifier avant de choisir l’offre gratuite

Au 8 décembre 2026, l’offre **Basic** de Gen 3 coûte **0 USD par mois** et fixe des quotas pour les builds et le calcul, le transfert de données et les requêtes CDN. Si vous dépassez le quota de transfert ou de requêtes CDN avec Basic, Amplify cesse de servir le site jusqu’au renouvellement du quota ou au passage à une offre supérieure. Les services associés tels que S3, Route 53 et CloudWatch Logs peuvent être facturés séparément. Pour un usage qui dépasse la démo personnelle, vérifiez le prix mensuel et **les conséquences d’un quota atteint sur les déploiements et l’accès au site**. [Tarifs d’Amplify](https://aws.amazon.com/amplify/pricing/) · [Quotas et conséquences d’un dépassement](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)

---

*J’ai consulté la documentation officielle d’AWS et lancé le build d’un exemple React en local avec Node.js 24.13.0 et Vite 8.4.1. Je n’ai effectué ni déploiement depuis la console ni redéploiement déclenché par un push sur GitHub dans un compte AWS.*
