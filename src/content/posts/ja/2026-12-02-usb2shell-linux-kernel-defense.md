---
{
  "title": "USB2Shell（CVE-2026-98232）— ログイン前にUSBを認識するLinuxカーネルの脆弱性",
  "description": "USB機器の認識時に生じるリスクとDebian・Ubuntuの修正基準を確認し、パッチ適用の前後に稼働中のLinuxカーネルを確かめる手順を紹介します。",
  "language": "ja",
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
  "reviewScope": "公式CVE記録、各ディストリビューションの告知、USB機器ポリシーの文書を照合しました。",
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

未修正のLinuxカーネルは、USBストレージ機器の認識時に機器から返された応答の長さを十分に検証せず、メモリを破損することがあります。条件によっては管理者権限でコードが実行されるおそれもあります。第三者が触れられるUSBポートを備えたキオスク端末、現場のゲートウェイ、携帯機器から確認してください。 [公式CVE記録](https://www.cve.org/CVERecord?id=CVE-2026-98232)

## 画面ロック中でもカーネルはUSB機器を認識します

画面ロックはユーザーセッションを保護します。自動マウントの設定は、認識済みの機器のファイルシステムをマウントするかどうかを制御します。カーネルによる機器の認識はそれより前に行われるため、ログインやファイルシステムのマウントがなくても脆弱性の影響が生じる可能性があります。

LinuxプロジェクトのCNAがCVEを公開したのは **2026年10月6日** です。パッチの提供時期はディストリビューションのリリースやパッケージによって異なります。CVSS 3.1の基本値 **8.4** はRed Hatによる評価です。影響を受けるパッケージが動作しているかどうかと、機器が実際に侵害されたかどうかは、それぞれ別の証拠で確認してください。 [CVEの公開メタデータ](https://cveawg.mitre.org/api/cve/CVE-2026-98232) · [Red Hatの評価](https://access.redhat.com/security/cve/cve-2026-98232)

## 稼働中のカーネルをディストリビューションの告知と照合する

![確認の流れ。ディストリビューションと稼働中のカーネルを調べ、告知と照合します。修正が必要ならパッチを適用して再起動し、稼働中のカーネルと機器の主要機能を確認します。](/assets/img/architecture/usb2shell-kernel-check-ja.svg)

確認対象のLinuxホストのシェルで、次の読み取り専用コマンドを実行してください。管理者権限は不要です。想定される出力は、ディストリビューション情報（通常は `ID` と `VERSION_ID` を含む）と、稼働中のカーネルのリリース文字列です。

```sh
cat /etc/os-release
uname -r
```

稼働中のカーネルがどの提供元パッケージに由来するかを調べ、そのディストリビューションのリリースとパッケージ系統に対応する告知を確認してください。ディストリビューションは既存のカーネル系統にも修正をバックポートするため、カーネルのバージョン番号の比較だけでは影響の有無を判断できません。下表は **修正が入った最初のバージョン** を示します。たとえば確認時点でDebian 13のセキュリティリポジトリの表には、より新しい `6.12.118-1` が掲載されていました。修正が入った最初のバージョンは `6.12.113-1` です。 [Debianセキュリティトラッカー](https://security-tracker.debian.org/tracker/CVE-2026-98232) · [Ubuntuのセキュリティ告知](https://ubuntu.com/security/CVE-2026-98232)

| ディストリビューション | ソースパッケージ | 最初の修正版または状態 |
| --- | --- | --- |
| Debian 12 | `linux` | 影響なし。標準パッケージに脆弱なコードは含まれません。 |
| Debian 12 | `linux-6.12` | `6.12.113-1~deb12u1` |
| Debian 13 | `linux` | `6.12.113-1` |
| Ubuntu 22.04 LTS | `linux-hwe-6.8` | `6.8.0-149.149~22.04.1` |

## パッチ適用後に機器を確認する

影響を受ける機器には、提供元がサポートするカーネルパッチを適用し、メンテナンス時間帯に再起動してください。再起動後に同じコマンドを再実行し、稼働中のカーネルが修正済みパッケージのビルドと一致するかを確認します。その後、機器の主要機能と必要な周辺機器が正常に動くかを確認してください。

パッチ適用が遅れる場合は、外部から触れられるUSBポートへの物理的なアクセスを制限してください。組織が必要な周辺機器や機能で検証済みのUSB機器許可ポリシーも適用できます。これらは露出を一時的に減らす対策です。 [Red HatのUSB機器保護ガイド](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/protecting-systems-against-intrusive-usb-devices_security-hardening)
