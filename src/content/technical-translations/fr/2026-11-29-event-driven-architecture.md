---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "fr",
  "translationKey": "2026-11-29-event-driven-architecture",
  "routeSlug": "2026-11-29-event-driven-architecture",
  "kind": "post",
  "title": "Architecture événementielle : qui prend le relais après la réception d’une commande ?",
  "description": "Une boutique en ligne illustre la différence entre réception et confirmation, la boîte d’envoi transactionnelle et le traitement des doublons et des événements désordonnés.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-event-driven-architecture.md",
  "sourceSha256": "b0e7e5683dbab19081a20a7670c2b7532378975383c031a0596365a0fd2a0b0a",
  "draftSha256": "98aa5995646e78bea9b387117bc432c6f2aaef4b879052ab3409d5dedfd23038",
  "manifestPath": ".pipeline/technical-translations/batch-169/manifest.json",
  "manifestSha256": "48012380bcea345baf0a839511bc6fb5cacf8eaf81806413211ab70284ef9c05",
  "publishedAt": "2026-11-29T05:27:03.064Z",
  "updatedAt": "2026-11-29T05:27:03.064Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 236,
    "approvedAt": "2026-11-29T05:27:03.064Z",
    "basis": "The owner explicitly requested publication of the approved event-driven architecture draft using the established nine-language workflow; PR #236 records the selected article and its seven pinned translations."
  }
}
---

Lorsqu’une boutique en ligne reçoit une commande, elle doit en informer le client, l’afficher dans le tableau de bord opérationnel et la comptabiliser. Si l’API de commande appelle directement tous ces services, un serveur de notification lent peut aussi retarder la réponse à la commande. Cette boutique sert ici d’exemple.

Dans une architecture événementielle, le service de commande publie **le fait qu’il a reçu une commande**. Le service de notification et celui des statistiques reçoivent le même événement et effectuent chacun leur travail. Le service de commande peut accuser réception sans attendre l’envoi de la notification ou la mise à jour des statistiques. Il faut d’abord décider **ce qui doit être terminé lorsque le client lit « commande reçue »**. [Architecture événementielle dans le Microsoft Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven)

## Distinguer la réception de la commande de sa confirmation

`PlaceOrder` est une **commande** au sens logiciel qui demande au service d’accepter une commande client. Le service de commande peut refuser une requête invalide. `OrderPlaced` est l’**événement** qu’il publie après avoir reçu la commande. Le service de notification envoie un accusé de réception et le service de statistiques comptabilise la commande. Si le tableau de bord opérationnel s’abonne ensuite au même événement, il suffit que l’événement contienne les informations nécessaires pour se passer d’un appel supplémentaire dans l’API de commande.

Par exemple, s’il reste à réserver le stock et à obtenir l’autorisation de paiement, affichez **Commande reçue · En attente de confirmation**. Une fois les deux conditions remplies, confirmez la commande et publiez `OrderConfirmed`. Si le stock ne peut être réservé, enregistrez l’état d’échec et traitez les suites. Si le paiement a déjà été autorisé, il peut notamment falloir annuler son autorisation. Les noms d’événements, les états de commande et les messages affichés au client doivent avoir le même sens.

## La commande peut être enregistrée alors que l’événement se perd

Supposons que le processus s’arrête juste après avoir validé la transaction de la commande en base, avant de publier l’événement. La commande du client reste en base, mais ni le service de notification ni celui des statistiques ne l’apprennent. Si l’événement est publié en premier et que l’écriture en base échoue, les consommateurs risquent de traiter une commande inexistante.

Une solution est la **boîte d’envoi transactionnelle**. Enregistrez la ligne de commande et celle de l’événement à publier dans la même transaction de base de données. Un relais distinct lit les événements validés et les envoie au courtier de messages. Si le relais s’arrête après la validation de la commande, l’enregistrement à publier est toujours en base à son redémarrage. [Le modèle de boîte d’envoi transactionnelle d’AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

![Les lignes de commande et de boîte d’envoi sont validées ensemble. L’accusé de réception et la publication vers le courtier avancent indépendamment. Les abonnés traitent séparément la notification, le comptage et la mise à jour du tableau de bord.](/assets/diagrams/technical/fr-2026-11-29-event-driven-architecture.svg)

Après la validation de la transaction, l’accusé de réception et la publication par le relais peuvent avancer indépendamment. La notification, le comptage et la mise à jour du tableau de bord sont des résultats distincts du traitement par les abonnés. Le schéma illustre le cas où tout se passe bien.

Exécutez l’exemple suivant avec Python 3. Il traite une seule commande. Une liste tient lieu de courtier et chaque ligne affichée représente le résultat d’un abonné. Pour faciliter la lecture, la démonstration appelle les différentes parties dans un ordre fixe. Dans l’architecture, le relais peut traiter les lignes validées indépendamment de la réponse. L’exemple se limite au cas de réussite et omet les nouvelles tentatives et le traitement des doublons.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
    CREATE TABLE orders (id TEXT PRIMARY KEY, status TEXT NOT NULL);
    CREATE TABLE outbox (order_id TEXT NOT NULL, event_type TEXT NOT NULL);
""")
broker = []

def place_order(order_id):
    with db:
        db.execute("INSERT INTO orders VALUES (?, ?)", (order_id, "received"))
        db.execute("INSERT INTO outbox VALUES (?, ?)", (order_id, "OrderPlaced"))
    return f"Order received: {order_id}"

def relay():
    for event in db.execute("SELECT order_id, event_type FROM outbox"):
        broker.append(event)

def subscribers(event):
    order_id, event_type = event
    if event_type == "OrderPlaced":
        return [f"Notification: {order_id}", "Order count: +1", f"Dashboard: {order_id}"]

print(place_order("order-1"))
relay()
print(*subscribers(broker[0]), sep="\n")
```

Voici la sortie attendue pour cette exécution.

```text
Order received: order-1
Notification: order-1
Order count: +1
Dashboard: order-1
```

## Appliquer l’effet métier une seule fois même si l’événement revient

Le courtier peut avoir reçu l’événement lorsque le relais s’arrête, avant que celui-ci ait marqué l’envoi comme terminé dans la boîte d’envoi. Au redémarrage, le relais peut republier le même `eventId`. Si le consommateur chargé des statistiques augmente le compteur à chaque réception, une même commande sera comptée deux fois.

Le consommateur peut imposer une contrainte d’unicité sur `eventId` et **enregistrer le traitement et mettre à jour le compteur dans la même transaction de base de données**. Si l’identifiant a déjà été traité, il ignore la mise à jour. Une action comme l’envoi d’un e-mail par un service externe ne peut pas participer à cette transaction et nécessite un mécanisme distinct, par exemple une clé d’idempotence prise en charge par le service d’envoi. [Recommandations d’AWS sur les messages en double](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html#transactional-outbox-issues)

L’ordre compte aussi dans certains traitements. Si le tableau de bord reçoit d’abord `OrderCancelled` pour une commande, puis `OrderPlaced` avec retard, appliquer ce dernier événement seul pourrait faire réapparaître la commande annulée. Pour cette projection de l’état courant, incluez la version de la commande dans chaque événement. Même si la commande ne figure pas encore dans la projection, enregistrez l’état annulé et sa version. L’événement arrivé en retard ne pourra pas écraser cet état si sa version est antérieure. Les consommateurs qui cumulent les changements peuvent quand même avoir besoin des événements plus anciens.

## Déterminer ce qui doit être terminé avant de répondre

Pour introduire des événements, commencez par écrire **ce qui doit être vrai** au moment où l’API de commande répond avec succès. Ici, la réception de la commande et l’enregistrement dans la boîte d’envoi doivent déjà être sauvegardés. La notification et les statistiques peuvent suivre plus tard sans changer le sens de l’accusé de réception. Elles se prêtent donc bien à un traitement événementiel.

Pour commencer, séparer la notification suffit. Arrêtez le relais juste après la réception d’une commande, puis redémarrez-le et vérifiez que l’événement est livré. Vérifiez aussi qu’envoyer deux fois le même événement ne reproduit pas l’effet métier et que l’identifiant de commande permet de retrouver la trace de publication et les échecs de consommation. Une fois ces trois points confirmés, appliquez les mêmes critères pour séparer d’autres traitements ultérieurs.

L’article pratique existant montre comment plusieurs consommateurs Kafka lisent et rejouent les mêmes enregistrements. [Flux d’événements Kafka avec partitions, groupes de consommateurs, offsets et rejeu](../2026-10-31-kafka-event-streaming/)
