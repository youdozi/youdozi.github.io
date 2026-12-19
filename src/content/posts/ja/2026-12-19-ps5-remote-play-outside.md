---
{
  "title": "PS5のリモートプレイが外出先からつながらないとき",
  "description": "自宅では接続できるPS5のリモートプレイを、レストモードの復帰、外出先のWi-Fi、モバイルデータ通信の順に切り分けます。",
  "language": "ja",
  "translationKey": "2026-12-19-ps5-remote-play-outside",
  "routeSlug": "2026-12-19-ps5-remote-play-outside",
  "kind": "post",
  "publishedAt": "2026-12-19T18:26:49+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "hardware"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "2026年12月19日にSonyのPlayStation公式サポートで設定項目と接続条件を確認しました。PS5・スマートフォン・ルーターを使った接続試験やエラーの再現は行っていません。",
  "reviewSources": [
    "https://www.playstation.com/ja-jp/support/games/playstation-remote-play-on-mobile-devices/",
    "https://www.playstation.com/ja-jp/support/games/ps4-remote-play-connection-troubleshooting/",
    "https://www.playstation.com/ja-jp/support/error-codes/ps5/nw-102308-4/",
    "https://status.playstation.com/"
  ]
}
---

自宅のWi-FiではPS5の画面が表示されるのに外出先ではつながらない場合は、まず **レストモードからPS5を起動できるか**を確認します。次に同じ端末とアカウントで外部回線を2つ試すと、調べる範囲を絞れます。アプリのインストールや初回接続は [11月30日のPS5リモートプレイガイド](/ja/posts/2026-11-30-ps5-remote-play-guide/)を参照してください。

![自宅でつながり外出先で失敗する場合に、レストモードからの接続と外部回線2つを確認して相談先を決めるフロー](/assets/img/architecture/2026-12-19-ps5-remote-play-outside-ja.svg)

図は自宅のWi-Fiで接続できたあともエラーが残る場合の流れです。具体的なエラーや両方の外部回線で接続できた場合の扱いは以下で説明します。

## レストモードからの接続を確認する

PS5の電源を入れて自宅のWi-Fiで接続します。いったん切断してPS5をレストモードにし、同じ端末で再接続します。電源が入っているときだけつながる場合は、**［設定］→［システム］→［省電力］→［レストモード中に使う機能］**で、**［常にインターネットに接続］**と**［ネットワーク経由でPS5の電源を入れる］**を確認してください。完全に電源が切れたPS5はこの方法で起動できません。すでに外出して本体の状態を確認できない場合は、帰宅してから確認してください。 [PlayStationのモバイル設定](https://www.playstation.com/ja-jp/support/games/playstation-remote-play-on-mobile-devices/)

## 外出先の回線を2つ比較する

PS5の電源状態とアカウントをそろえたまま、利用可能な外出先のWi-Fiとスマートフォンのモバイルデータ通信で各1回試します。後者はアプリで **［設定］→［モバイルデータ］→［モバイルデータを使用］**を確認し、Wi-Fiを切って試してください。Wi-Fiにつながっている間、アプリはその回線を使い続けます。通信量や料金が気になる場合は、外出先のWi-Fiを2つ使って比較します。通信事業者や回線によってはモバイルデータ通信で利用できないことがあります。 [PlayStationのモバイル設定](https://www.playstation.com/ja-jp/support/games/playstation-remote-play-on-mobile-devices/)

片方だけ失敗する場合は、そのネットワークの管理者や通信事業者に結果を伝えます。モバイルアプリの **［設定］→［NATタイプ］**でタイプ3が表示されたり、タイプを確認できなかったりする場合は、接続が制限される可能性があります。両方で失敗したら、帰宅後にPS5の **［設定］→［ネットワーク］→［接続状況］→［インターネット接続を診断する］**を確認し、下記の項目を記録します。両方つながった場合は、再発時に比較できるようそれぞれの接続条件を記録してください。 [PlayStationの接続トラブル対処](https://www.playstation.com/ja-jp/support/games/ps4-remote-play-connection-troubleshooting/)

## エラーが出たときに先に見る項目

| 症状 | 確認する順序 |
| --- | --- |
| アプリにサインインできない | PlayStationのサービス状況を確認します。障害中は復旧を待ちます。正常なら端末のインターネット接続とPS5で使っているアカウントを確認し、アプリを再起動します。 |
| 本体が見つからない、接続がタイムアウトする | レストモードからの接続を確認し、次に外部回線を比較します。アプリにコードが出たらメッセージと合わせて記録します。 |
| PS5に `NW-102308-4` と表示される | Sonyは、PS5からPlayStationへの接続時に生じる通信エラーと案内しています。サービス状況を確認し、本体を操作できるときにインターネット接続の診断結果を記録します。 |
| 接続後に映像が途切れる | 自宅側のアップロードと外出先の端末のダウンロードを先に確認します。Sonyの最低要件は各回線で上り・下りとも5 Mbps、推奨はともに15 Mbps以上です。速度を満たしても映像が安定するとは限りません。 |

[PlayStationのサービス状況](https://status.playstation.com/) · [NW-102308-4の公式案内](https://www.playstation.com/ja-jp/support/error-codes/ps5/nw-102308-4/) · [PlayStationの接続トラブル対処](https://www.playstation.com/ja-jp/support/games/ps4-remote-play-connection-troubleshooting/)

## 切り分けをやめて相談する目安

外部回線2つで同じエラーが繰り返される場合や、次の手順でルーターやセキュリティーの設定変更が必要になる場合は、そこで切り分けを止めます。ファイアウォールとルーターの設定は維持してください。相談時は、**エラー文とコード、発生時刻、PS5の電源状態、回線ごとの結果、確認できたNATタイプ**を伝えます。自宅でPS5のインターネット接続診断に失敗する場合は自宅の回線事業者へ、外部回線の片方だけで失敗する場合はその管理者や通信事業者へ、自宅の接続が正常で両方の外部回線で失敗し続ける場合はPlayStationサポートへ相談してください。

以下は図に対応する**擬似コード**です。入力は接続を試して手元に記録した結果です。たとえば自宅でレストモードから接続でき、外出先のWi-Fiも使えてモバイルデータ通信だけが失敗した場合、想定する結果はモバイル回線の通信事業者への相談です。

```text
if home_rest_mode_connection == failed:
    return check_console_at_home
if outside_a == failed and outside_b == failed:
    return record_results_and_contact_support
if outside_a == failed or outside_b == failed:
    return contact_provider_of_failed_network
return record_working_conditions
```

*2026年12月19日にSonyのPlayStation公式サポートで設定項目と接続条件を確認しました。PS5・スマートフォン・ルーターを使った接続試験やエラーの再現は行っていません。*
