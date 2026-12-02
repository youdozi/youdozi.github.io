---
{
  "title": "USB2Shell (CVE-2026-98232) — Une faille du noyau Linux lors de la détection USB avant l’ouverture de session",
  "description": "Identifiez le risque à la détection des périphériques USB, consultez les versions corrigées de Debian et d’Ubuntu et vérifiez le noyau Linux en cours d’exécution avant et après le correctif.",
  "language": "fr",
  "translationKey": "2026-12-02-usb2shell-linux-kernel-defense",
  "routeSlug": "2026-12-02-usb2shell-linux-kernel-defense",
  "kind": "post",
  "publishedAt": "2026-12-02T09:55:46+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "linux",
    "usb",
    "usb2shell",
    "security"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "Vérification du dossier CVE officiel, des avis des distributions et de la documentation sur les politiques USB.",
  "reviewSources": [
    "https://www.cve.org/CVERecord?id=CVE-2026-98232",
    "https://cveawg.mitre.org/api/cve/CVE-2026-98232",
    "https://security-tracker.debian.org/tracker/CVE-2026-98232",
    "https://ubuntu.com/security/CVE-2026-98232",
    "https://access.redhat.com/security/cve/cve-2026-98232",
    "https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/protecting-systems-against-intrusive-usb-devices_security-hardening"
  ]
}
---

Un noyau Linux non corrigé peut subir une corruption de mémoire lorsqu’il détecte un périphérique de stockage USB, car il ne vérifie pas suffisamment la longueur d’une réponse du périphérique. Dans certaines conditions, la faille peut permettre l’exécution de code avec des privilèges d’administration. Vérifiez en priorité les bornes, les passerelles de terrain et les équipements portables dont les ports USB sont accessibles à des tiers. [Dossier CVE officiel](https://www.cve.org/CVERecord?id=CVE-2026-98232)

## Le noyau peut détecter un périphérique USB même si l’écran est verrouillé

Le verrouillage de l’écran protège la session utilisateur. Les réglages du montage automatique déterminent si le système de fichiers d’un périphérique déjà détecté est monté. Le noyau détecte le périphérique plus tôt. La faille peut donc avoir un effet même sans ouverture de session ni montage du système de fichiers.

La CNA du projet Linux a publié la CVE le **6 octobre 2026**. La disponibilité du correctif dépend de la version de la distribution et du paquet. La note de base CVSS 3.1 de **8,4** est celle de Red Hat. Déterminer si un équipement exécute un paquet vulnérable et établir s’il a été compromis demandent des éléments distincts. [Métadonnées de publication de la CVE](https://cveawg.mitre.org/api/cve/CVE-2026-98232) · [Évaluation de Red Hat](https://access.redhat.com/security/cve/cve-2026-98232)

## Comparez le noyau actif à l’avis de la distribution

![Étapes de vérification. Identifiez la distribution et le noyau actif, puis consultez l’avis. Si un correctif est nécessaire, appliquez-le et redémarrez, puis vérifiez le noyau et les fonctions essentielles de l’équipement.](/assets/img/architecture/usb2shell-kernel-check-fr.svg)

Exécutez ces commandes en lecture seule dans un shell sur l’hôte Linux à vérifier. Elles ne nécessitent pas de privilèges d’administration. Le résultat attendu contient des informations sur la distribution, généralement `ID` et `VERSION_ID`, puis l’identifiant de version du noyau actif.

```sh
cat /etc/os-release
uname -r
```

Identifiez le paquet du fournisseur qui a installé le noyau actif et consultez l’avis pour la version de la distribution et la branche du paquet. Les distributions reportent des correctifs sur des branches existantes du noyau. Le seul numéro de version du noyau ne permet donc pas de savoir s’il est concerné. Le tableau indique les **premières versions corrigées**. Par exemple, lors de la vérification, le dépôt de sécurité de Debian 13 affichait la version plus récente `6.12.118-1`, alors que la première version corrigée est `6.12.113-1`. [Debian Security Tracker](https://security-tracker.debian.org/tracker/CVE-2026-98232) · [Avis de sécurité d’Ubuntu](https://ubuntu.com/security/CVE-2026-98232)

| Distribution | Paquet source | Première version corrigée ou état |
| --- | --- | --- |
| Debian 12 | `linux` | Non concerné. Le paquet par défaut ne contient pas le code vulnérable. |
| Debian 12 | `linux-6.12` | `6.12.113-1~deb12u1` |
| Debian 13 | `linux` | `6.12.113-1` |
| Ubuntu 22.04 LTS | `linux-hwe-6.8` | `6.8.0-149.149~22.04.1` |

## Vérifiez l’équipement après la mise à jour

Sur les équipements concernés, appliquez le correctif du noyau pris en charge par le fournisseur et redémarrez pendant une fenêtre de maintenance. Après le redémarrage, relancez les mêmes commandes pour vérifier que le noyau actif correspond à la compilation du paquet corrigé. Vérifiez ensuite le fonctionnement des fonctions essentielles et des périphériques nécessaires.

Si l’application du correctif prend du retard, limitez l’accès physique aux ports USB exposés. Vous pouvez aussi appliquer une politique d’autorisation des périphériques USB que votre organisation a validée avec les périphériques et les fonctions nécessaires. Ces mesures réduisent temporairement l’exposition. [Guide Red Hat sur la protection contre les périphériques USB](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/protecting-systems-against-intrusive-usb-devices_security-hardening)
