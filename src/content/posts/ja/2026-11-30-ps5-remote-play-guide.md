---
{
  "title": "PS5のリモートプレイ設定ガイド — スマホやPCから自宅のPS5に接続する",
  "description": "スマホ、Windows PC、MacでPS Remote Playを使う手順です。レストモードからの接続、DualSenseのペアリング、モバイルデータ通信と接続トラブルを扱います。",
  "language": "ja",
  "translationKey": "2026-11-30-ps5-remote-play-guide",
  "routeSlug": "2026-11-30-ps5-remote-play-guide",
  "kind": "post",
  "publishedAt": "2026-11-30T22:16:27+09:00",
  "categories": [
    "troubleshooting"
  ],
  "tags": [
    "hardware"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "PlayStationの公式サポートでメニュー表記と接続手順を確認しました。実機での接続テストや遅延の測定は行っていません。",
  "reviewSources": [
    "https://www.playstation.com/ja-jp/remote-play/",
    "https://www.playstation.com/ja-jp/support/games/playstation-remote-play-on-pc-and-mac/",
    "https://www.playstation.com/ja-jp/support/games/playstation-remote-play-on-mobile-devices/",
    "https://www.playstation.com/ja-jp/support/hardware/pair-dualsense-controller-bluetooth/",
    "https://www.playstation.com/ja-jp/support/games/ps4-remote-play-connection-troubleshooting/"
  ]
}
---

PS5で**リモートプレイを有効にする**をオンにし、スマホやパソコンの **PS Remote Play** に、PS5と同じPlayStationアカウントでサインインします。外出先で使う予定なら、PS5が**レストモード**でも再接続できるか、先に確認してください。初回の接続を自宅で済ませておけば、つながらないときに本体の設定をすぐに確認できます。[PlayStationのリモートプレイ案内](https://www.playstation.com/ja-jp/remote-play/)

<figure>
  <img src="/assets/img/blog/troubleshooting/ps5-and-dualsense.jpg" alt="縦置きのPS5本体と、その横で充電中の白いDualSenseワイヤレスコントローラー" width="1430" height="1722" loading="lazy" decoding="async">
  <figcaption>PS5本体とDualSenseワイヤレスコントローラー。元の写真を変更せずに掲載しています。 <a href="https://commons.wikimedia.org/wiki/File:PlayStation_5_and_DualSense.jpg">Osh33m · Wikimedia Commons</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></figcaption>
</figure>

## 1. PS5のリモートプレイとレストモードを設定する

1. PS5のホーム画面から **設定 → システム → リモートプレイ** を開き、**リモートプレイを有効にする**をオンにします。
2. **設定 → システム → 省電力 → レストモード中に使う機能**を開きます。
3. **常にインターネットに接続**と**ネットワーク経由でPS5の電源を入れる**を両方オンにします。

両方をオンにすると、アプリからレストモードのPS5を起動して接続できます。外出前には、電源メニューから**レストモードにする**を選んでください。本体の電源を完全に切ると、アプリからこの方法で起動できません。[PlayStationのPS5設定手順](https://www.playstation.com/ja-jp/support/games/playstation-remote-play-on-pc-and-mac/)

## 2. スマホ・タブレット、Windows PC、Macから接続する

| 使用する機器 | 接続方法 |
|---|---|
| **iPhone・iPad・Android** | アプリストアから **PS Remote Play** をインストールします。PS5と同じアカウントでサインインして **PS5** を選びます。画面上のタッチ操作か、対応コントローラーを使えます。 |
| **Windows PC・Mac** | 公式サイトから **PS Remote Play** をインストールします。データ転送に対応したUSBケーブルでDualSenseをパソコンにつなぎ、アプリに同じアカウントでサインインして **PS5** を選びます。 |

DualSenseをスマホとBluetoothで初めてペアリングするときは、コントローラーの電源を切り、**クリエイトボタンとPSボタン**を同時に長押しします。ライトバーが点滅したら、スマホのBluetooth一覧からコントローラーを選びます。[モバイル機器での接続](https://www.playstation.com/ja-jp/support/games/playstation-remote-play-on-mobile-devices/) · [PC・Macでの接続](https://www.playstation.com/ja-jp/support/games/playstation-remote-play-on-pc-and-mac/) · [DualSenseのペアリング](https://www.playstation.com/ja-jp/support/hardware/pair-dualsense-controller-bluetooth/)

PCやMacのアプリでPS5が自動で見つからない場合は、パソコンとPS5を**同じネットワーク**に接続します。PS5の **設定 → システム → リモートプレイ → 機器をペアリング** に表示された数字を、アプリの手動登録画面に入力します。[PlayStationの手動登録手順](https://www.playstation.com/ja-jp/support/games/playstation-remote-play-on-pc-and-mac/)

## 3. 外出前にレストモードからもう一度つなぐ

まず自宅で、スマホやパソコンにPS5の画面が表示されるか確かめます。接続を解除してPS5を**レストモード**にし、アプリから再接続します。うまくいったら、出かける前にスマホのWi-Fiを切り、モバイルデータ通信でも試せます。アプリの **設定 → モバイルデータ → モバイルデータを使用** をオンにしてください。ストリーミング通信はモバイルデータ使用量に含まれます。[PlayStationのモバイルデータ設定](https://www.playstation.com/ja-jp/support/games/playstation-remote-play-on-mobile-devices/)

PlayStationの目安は**アップロード・ダウンロードともに最低5 Mbps**で、より快適に使うには**それぞれ15 Mbps以上**です。外出先では、スマホのダウンロード速度に加えて**自宅のPS5側のアップロード速度**も確認してください。自宅で映像が頻繁に途切れるなら、PS5をLANケーブルでルーターにつなぐか、プレイに使う機器を5 GHzのWi-Fiにつないで比べてみてください。[PlayStationの接続トラブル対処法](https://www.playstation.com/ja-jp/support/games/ps4-remote-play-connection-troubleshooting/)

| 症状 | 最初に確認すること |
|---|---|
| PS5の電源が入っているときしか接続できない | **常にインターネットに接続**と**ネットワーク経由でPS5の電源を入れる**が両方オンか確認します。 |
| 自宅ではつながるが、外出先ではつながらない | PS5がレストモードか確認し、接続に使う機器を別のネットワークで試します。アプリに **NATタイプ3** と表示される場合、そのネットワークで接続が制限されることがあります。 |
| 映像は出るがコントローラーが反応しない | コントローラーがPS5につながったままか確認し、映像を表示しているスマホやパソコンに接続します。 |

[PlayStationのリモートプレイに関するトラブルシューティング](https://www.playstation.com/ja-jp/support/games/ps4-remote-play-connection-troubleshooting/)

スマホでAirPodsやGalaxy Budsを使うなら、イヤホンは **PS Remote Playを実行しているスマホ**につなぎます。PS5本体から直接音を聞く方法は、別の記事で紹介しています。[PS5に有線・無線イヤホンを接続する方法](/ja/posts/2026-11-30-ps5-earbuds-guide/)

*PlayStationの公式サポートでメニュー表記と接続手順を確認しました。実機での接続テストや遅延の測定は行っていません。*
