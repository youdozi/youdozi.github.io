---
{
  "title": "Architecture d’une boutique en ligne, partie 2 — Réserver le stock et encaisser en production",
  "description": "Gérer indépendamment les réservations, les tentatives de paiement externes, l’expédition et les remboursements dans un monolithe modulaire.",
  "language": "fr",
  "translationKey": "2026-11-30-own-store-architecture-part-2",
  "routeSlug": "2026-11-30-own-store-architecture-part-2",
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
    "https://www.postgresql.org/docs/17/explicit-locking.html",
    "https://docs.stripe.com/api/idempotent_requests",
    "https://docs.stripe.com/webhooks"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "Verrous de ligne PostgreSQL et contrats Stripe d’idempotence et de webhook consultés. Concurrence, nouvel appel et rollback multi-SKU vérifiés en local."
}
---

Pour la première mise en production, regrouper les modules produits, commandes, stock, paiements et expédition dans une application. PostgreSQL conserve les données de référence. Les processus en arrière-plan appellent le prestataire de paiement, expirent les réservations, rapprochent les paiements et envoient les notifications. La commande fictive 9001 porte sur un `TOTE-NVY` à 18 000 KRW. La base fait foi pour le stock et le prestataire confirme le paiement.

## Étendre le schéma d’abord

| Données ajoutées | Contrainte et responsabilité |
|---|---|
| Réservations | `inventory.reserved` est compris entre zéro et `on_hand`. Ce solde de vente exclut les unités déjà affectées à une commande encaissée, même avant leur expédition. `stock_hold` a une ligne par commande et SKU, avec quantité et échéance. |
| Demandes de commande et tentatives de paiement | `checkout_request` associe une empreinte et un ID de commande au couple unique client et clé de requête. `payment_attempt` inclut une clé étrangère vers la commande, une clé d’opération unique, le montant, la devise et le couple unique compte du prestataire et ID de paiement. |
| Webhooks, expédition et remboursements | `webhook_inbox` impose l’unicité du compte et de l’ID d’événement. `shipment` a une clé étrangère vers la commande et un état propre. `refund` a une clé étrangère vers le paiement, un montant positif, une clé d’opération unique et le couple unique compte et ID de remboursement du prestataire. |
| Outbox et audit | Ici, `outbox` a une ligne par commande et type d’événement. L’audit indique qui a agi, sur quoi, quand et pourquoi. |

Suivre séparément les commandes en attente, réservées, confirmées ou annulées, et les tentatives de paiement demandées, inconnues, réussies ou échouées. L’expédition est en préparation ou expédiée. Le remboursement est accepté, en cours, inconnu, terminé ou échoué. Fixer prix et lignes avant de valider ensemble commande et clé de requête. Pour le même client, la même clé et la même empreinte, renvoyer la commande existante. Une autre empreinte est un conflit. Les lignes soumises à réservation deviennent immuables.

## Réserver dans une transaction courte

![Commande 9001 · pending → Verrouiller → réserver par ID de SKU → Réservation + outbox / Rollback sur erreur](/assets/img/architecture/2026-11-30-own-store-architecture-part-2-fr.svg)

Dans la base de test PostgreSQL 17 de la première partie, exécuter le DDL des réservations et l’appel. Le paramètre est l’ID `9001`. Verrouiller la commande, puis chaque SKU dans l’ordre croissant des ID numériques immuables. Respecter cet ordre pour l’expiration, la consommation et l’annulation. Le schéma montre la première réservation d’une commande `pending`.

```sql
ALTER TABLE inventory ADD COLUMN reserved integer NOT NULL DEFAULT 0
  CHECK (reserved BETWEEN 0 AND on_hand);

CREATE TABLE stock_hold (
  order_id bigint NOT NULL REFERENCES shop_order(id),
  sku_id bigint NOT NULL REFERENCES inventory(sku_id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  expires_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'consumed', 'released')),
  PRIMARY KEY (order_id, sku_id)
);
CREATE TABLE outbox (
  order_id bigint NOT NULL REFERENCES shop_order(id),
  event_type text NOT NULL,
  dispatched_at timestamptz,
  PRIMARY KEY (order_id, event_type)
);

CREATE FUNCTION reserve_order(p_order_id bigint) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  current_status text;
  item record;
  deadline timestamptz := statement_timestamp() + interval '15 minutes';
BEGIN
  SELECT status INTO current_status FROM shop_order
    WHERE id = p_order_id FOR UPDATE;
  IF current_status = 'reserved' THEN
    RETURN current_status;
  END IF;
  IF current_status IS DISTINCT FROM 'pending' OR NOT EXISTS (
    SELECT 1 FROM order_item WHERE order_id = p_order_id
  ) THEN
    RAISE EXCEPTION 'order_not_reservable';
  END IF;

  FOR item IN
    SELECT sku_id, quantity FROM order_item
      WHERE order_id = p_order_id ORDER BY sku_id
  LOOP
    UPDATE inventory SET reserved = reserved + item.quantity
      WHERE sku_id = item.sku_id AND on_hand - reserved >= item.quantity;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'insufficient_stock for SKU %', item.sku_id;
    END IF;
    INSERT INTO stock_hold VALUES
      (p_order_id, item.sku_id, item.quantity, deadline, 'active');
  END LOOP;

  UPDATE shop_order SET status = 'reserved' WHERE id = p_order_id;
  INSERT INTO outbox (order_id, event_type) VALUES (p_order_id, 'stock_reserved');
  RETURN 'reserved';
END $$;

BEGIN;
SELECT reserve_order(9001);
COMMIT;
```

Le résultat attendu est `reserved` et une unité réservée du SKU 101. La réservation et l’événement de l’outbox sont validés ensemble. Un nouvel appel sur une commande réservée renvoie l’état existant. Une commande absente ou inéligible déclenche `order_not_reservable`. Un manque de stock déclenche `insufficient_stock` et annule même les modifications de SKU précédents. L’exemple réserve pour 15 minutes. En production, limiter l’attente des verrous et la durée des instructions, puis revérifier l’échéance dans le processus d’arrière-plan. En local sous 17.12, les essais ont couvert le succès, le nouvel appel, deux sessions en concurrence pour la dernière unité et le rollback complet en cas de manque sur le deuxième SKU.

## Relier paiement et expédition

Le processus lit l’outbox après validation, puis verrouille la commande pour vérifier la validité de la réservation et l’état du paiement. Ignorer un paiement déjà réussi. Reprendre ou rapprocher la tentative en cours ou inconnue. La décision et l’enregistrement d’une nouvelle tentative se font dans la même transaction sous le verrou de la commande. Le montant provient du prix enregistré dans la commande. Le processus enregistre la tentative et une clé d’idempotence stable dans une transaction courte, **appelle le prestataire hors transaction** et enregistre son résultat séparément. Une panne après l’envoi se reprend avec le même ID d’opération. Le consommateur vérifie les états et les clés pour prévenir les effets répétés. Après un délai dépassé, le résultat reste inconnu jusqu’au rapprochement de l’opération initiale. Une relance aveugle après expiration de la clé du prestataire risque de débiter à nouveau.

Pour un webhook, vérifier le corps brut, la signature, le compte et l’environnement autorisés. Persister l’ID d’événement avant d’accuser réception. Faire correspondre commande, ID de paiement, montant et devise. En cas de doublon ou de réception dans le désordre, consulter l’état enregistré ou interroger le prestataire. La page de succès du navigateur sert à l’affichage. Stripe illustre les contrats de clé et de signature propres au prestataire.

L’expiration et la confirmation de paiement verrouillent la même commande. Si l’encaissement est confirmé pendant une réservation valide, réduire `reserved` et `on_hand` de la quantité réservée, consommer la réservation et valider avec la confirmation de commande. L’expédition est ensuite autorisée. L’expiration libère la réservation seule. En cas de confirmation après libération, bloquer l’expédition et rapprocher le paiement. Avec un ID d’opération stable, annuler l’autorisation si elle n’a pas été encaissée ou rembourser si elle l’a été. Pour un remboursement partiel, verrouiller la ligne de paiement et imposer **remboursements terminés, en cours ou inconnus + nouveau montant ≤ montant encaissé**. En cas de réponse perdue, rechercher le remboursement avant d’en créer un autre.

## Ordre de déploiement

Déployer d’abord les tables et contraintes. Connecter les processus et le récepteur avec vérification de signature en test. Donner des rôles distincts pour prix et stock, expédition et approbation des remboursements, et contrôler l’accès aux commandes côté serveur. Conserver les traces d’audit et restaurer une sauvegarde en environnement isolé pour relever le point de reprise et le délai. Avant quelques commandes réelles, répéter la concurrence sur la dernière unité, les événements en double ou dans le désordre, le paiement tardif et les remboursements concurrents. Les essais réalisés portent sur le SQL de réservation. Paiement, webhooks, expédition et reprise relèvent de la conception et des tests avant ouverture.

## Articles associés

- [Le dernier article en stock](../2026-11-22-commerce-system-design-last-unit-of-stock/)
- [Concevoir l’interface d’administration](../2026-11-23-commerce-admin-screen/)

## Documentation officielle

- [Explicit Locking](https://www.postgresql.org/docs/17/explicit-locking.html)
- [Stripe · Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- [Stripe · Webhooks](https://docs.stripe.com/webhooks)

Précédent — [Architecture d’une boutique en ligne, partie 1 — Prototyper avec une application et PostgreSQL](../2026-11-30-own-store-architecture-part-1/)

Suivant — [Architecture d’une boutique en ligne, partie 3 — Mesurer les goulots et évoluer avec le trafic](../2026-11-30-own-store-architecture-part-3/)
