---
{
  "title": "Architecture d’une boutique en ligne, partie 1 — Prototyper avec une application et PostgreSQL",
  "description": "Distinguer le produit des SKU vendables, vérifier à nouveau le prix du panier et enregistrer les conditions de la commande.",
  "language": "fr",
  "translationKey": "2026-11-30-own-store-architecture-part-1",
  "routeSlug": "2026-11-30-own-store-architecture-part-1",
  "kind": "post",
  "publishedAt": "2026-11-30T13:10:57+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture",
    "postgresql"
  ],
  "reviewSources": [
    "https://www.postgresql.org/docs/17/ddl-constraints.html"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "Documentation PostgreSQL 17 sur les contraintes consultée. Données initiales et enregistrement de la commande testés en environnement isolé, succès et échecs compris."
}
---

Le prototype doit montrer **si le client peut passer une commande et la consulter, et si l’équipe peut retrouver et traiter cette même commande**. Dans notre exemple fictif, un seul vendeur commercialise des biens physiques, avec un entrepôt et une devise. Une application sert la boutique et son administration, et écrit dans une instance PostgreSQL gérée. La base de test est isolée de la production. Un simulateur intégré reproduit l’acceptation, le refus et le délai dépassé d’un paiement.

## Données et ordre de mise en œuvre

Le produit 10, **Canvas Tote**, a deux variantes vendables, SKU 101 `TOTE-NVY` et SKU 102 `TOTE-NAT`. Chacune coûte 18 000 KRW et compte une unité en stock. Le panier 301 contient une unité du SKU 101. Les montants se stockent en entiers dans la plus petite unité du KRW, le won. La quantité va de 1 à 99 par SKU, et le prix unitaire de 0 à 100000000 wons. Le total additionne le prix unitaire enregistré × la quantité de chaque ligne. L’exemple laisse de côté la livraison, les taxes et les remises.

| Étape | Mise en œuvre et contrôle |
|---|---|
| Catalogue → panier | L’équipe saisit le produit, le prix et le stock de chaque SKU. Le client choisit la variante et la quantité. Rejeter les SKU inconnus et les quantités hors limites. |
| Prix proposé → commande | Le serveur relit l’état de commercialisation, le prix et le stock. Il copie le code SKU, le prix unitaire et la quantité. Si le prix change, afficher le nouveau montant et demander une confirmation. |
| Paiement simulé → consultation | Essayer l’acceptation, le refus et le dépassement de délai. Le client voit le résultat et l’équipe retrouve la commande 9001 et vérifie le montant convenu. |

Exécuter les deux blocs SQL, dans l’ordre, dans une base de test PostgreSQL 17 vide. Les clés primaires identifient les lignes. Les clés étrangères référencent les produits, SKU, paniers et commandes existants. Les clés primaires composites bloquent les lignes SKU en double. Un panier donne lieu à une seule commande. L’application ferme ensuite le panier.

```sql
CREATE TABLE product (
  id bigint PRIMARY KEY,
  title text NOT NULL
);
CREATE TABLE sku (
  id bigint PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES product(id),
  code text NOT NULL UNIQUE,
  price_minor bigint NOT NULL CHECK (price_minor BETWEEN 0 AND 100000000),
  listed boolean NOT NULL DEFAULT true,
  published_at timestamptz NOT NULL
);
CREATE TABLE inventory (
  sku_id bigint PRIMARY KEY REFERENCES sku(id),
  on_hand integer NOT NULL CHECK (on_hand >= 0)
);
CREATE TABLE cart (
  id bigint PRIMARY KEY
);
CREATE TABLE cart_item (
  cart_id bigint REFERENCES cart(id),
  sku_id bigint REFERENCES sku(id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (cart_id, sku_id)
);
CREATE TABLE shop_order (
  id bigint PRIMARY KEY,
  cart_id bigint NOT NULL UNIQUE REFERENCES cart(id),
  currency text NOT NULL CHECK (currency = 'KRW'),
  status text NOT NULL CHECK (status IN ('pending', 'reserved', 'confirmed', 'cancelled'))
);
CREATE TABLE order_item (
  order_id bigint REFERENCES shop_order(id),
  sku_id bigint REFERENCES sku(id),
  sku_code text NOT NULL,
  unit_minor bigint NOT NULL CHECK (unit_minor BETWEEN 0 AND 100000000),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (order_id, sku_id)
);

INSERT INTO product VALUES (10, 'Canvas Tote');
INSERT INTO sku VALUES
  (101, 10, 'TOTE-NVY', 18000, true, '2026-11-01 00:00:00+00'),
  (102, 10, 'TOTE-NAT', 18000, true, '2026-11-01 00:00:00+00');
INSERT INTO inventory VALUES (101, 1), (102, 1);
INSERT INTO cart VALUES (301);
INSERT INTO cart_item VALUES (301, 101, 1);
```

### Copier le panier dans une commande

![Panier 301 · 1 × SKU 101 → Vérifier la vente, le prix et le stock → Enregistrer la commande 9001 / Actualiser le prix](/assets/img/architecture/2026-11-30-own-store-architecture-part-1-fr.svg)

Le schéma suit la commande à un seul SKU du panier 301. Les valeurs `301`, `101`, `9001` et `18000` sont les entrées de l’exemple. L’application authentifie le propriétaire du panier et génère l’identifiant de commande côté serveur. Elle compare le prix accepté avec celui de la ligne SKU verrouillée et enregistre ce dernier. Ici, `pending` signifie « en attente de paiement ». Le stock reste disponible, sans réservation ni déduction.

```sql
BEGIN;
DO $$
DECLARE
  line record;
  expected_price constant bigint := 18000;
BEGIN
  SELECT s.id, s.code, s.price_minor, c.quantity, i.on_hand
    INTO line
    FROM cart_item c
    JOIN sku s ON s.id = c.sku_id
    JOIN inventory i ON i.sku_id = s.id
   WHERE c.cart_id = 301 AND s.id = 101 AND s.listed
     FOR UPDATE OF c, s, i;

  IF NOT FOUND OR line.price_minor <> expected_price
               OR line.on_hand < line.quantity THEN
    RAISE EXCEPTION 'refresh_quote';
  END IF;

  INSERT INTO shop_order VALUES (9001, 301, 'KRW', 'pending');
  INSERT INTO order_item VALUES
    (9001, line.id, line.code, line.price_minor, line.quantity);
END $$;
COMMIT;

SELECT o.id, o.currency, sum(i.unit_minor * i.quantity) AS total_minor
FROM shop_order o JOIN order_item i ON i.order_id = o.id
WHERE o.id = 9001
GROUP BY o.id, o.currency;
```

Le résultat attendu est `9001 | KRW | 18000`. SKU retiré de la vente, prix modifié ou stock insuffisant déclenchent `refresh_quote` et annulent l’écriture de la commande et de sa ligne. Une contrainte d’unicité empêche de réutiliser un panier. PostgreSQL 17.12 en local a donné le résultat attendu. Les essais ont couvert les changements de prix, le stock insuffisant, le panier réutilisé, les contraintes de référence, d’unicité, de plage et de devise, ainsi que la conservation du prix après modification du catalogue.

## Conditions de la première mise en production

Clients et équipe doivent distinguer paiement accepté, refusé et en cours, et retrouver la même commande. Les commandes, clients, clés de paiement et adresses de webhook de test restent dans un environnement à part, hors de l’import de production. Avant d’encaisser, vérifier la concurrence sur le stock, les nouvelles tentatives, le rapprochement des paiements, les droits et la restauration d’une sauvegarde. La suite réserve le stock pour la même commande de test 9001.

## Articles associés

- [Concevoir la base de données d’une boutique](../2026-11-22-commerce-database-design/)
- [Concevoir le parcours d’achat](../2026-11-23-commerce-storefront-design/)

## Documentation officielle

- [Ddl Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html)

Suivant — [Architecture d’une boutique en ligne, partie 2 — Réserver le stock et encaisser en production](../2026-11-30-own-store-architecture-part-2/)
