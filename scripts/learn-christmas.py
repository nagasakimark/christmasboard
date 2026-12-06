# Builds public/data/learn/christmas.json: the "クリスマス はかせ" topics.
# Text: simple Japanese for young elementary students. First-grade kanji are plain; other kanji get
# furigana as 漢字《よみ》. [日本語|English] = tap for English. Each question: the first choice is right
# (the card shuffles them).
#   python3 scripts/learn-christmas.py
import json, os

T = []
def topic(id, emoji, title, en, text, q, choices):
    T.append({'id': id, 'img': f'learn/christmas/{id}.webp', 'emoji': emoji, 'title': title, 'en': en,
              'text': text, 'q': q, 'choices': choices})

# ------------------------------------------------------------------ たべもの
topic('pudding', '🍮', 'クリスマス・プディング', 'Christmas pudding', [
    'イギリスの クリスマスの デザートは [クリスマス・プディング|Christmas pudding]。ドライフルーツが いっぱい 入った、くろくて まるい おかしです。',
    'クリスマスの 何週間《なんしゅうかん》も 前《まえ》に 作《つく》ります。家族《かぞく》 みんなで じゅんばんに まぜて、[ねがいごと|a wish]を します。',
    'むかしは 中に [コイン|a coin]を かくしました。コインが 当《あ》たった 人は、来年《らいねん》 ラッキー！',
    '食《た》べる 前《まえ》に おさけを かけて [火|fire]を つけます。青い 火が ゆらゆら もえて、みんな 「わあ！」',
], '食《た》べる 前《まえ》に、プディングに 何《なに》を する？', ['火を つける', 'こおらせる', 'クリームを なげる'])

topic('mince-pie', '🥕', 'サンタへの おもてなし', 'Treats for Santa', [
    'イギリスの 子どもは、クリスマスイブの 夜《よる》に [ミンスパイ|mince pie]と [ミルク|milk]を おいておきます。サンタさんへの 「おつかれさま」の プレゼントです。',
    'ミンスパイは ドライフルーツが 入った 小さな パイ。むかしは 肉《にく》が 入っていました！',
    'トナカイの ために [にんじん|a carrot]も おきます。朝《あさ》 おきると… パイが 半分《はんぶん》 なくなって、にんじんが かじられている かも！',
    'アメリカでは [クッキー|cookies]と ミルクを おくのが 人気《にんき》です。',
], 'トナカイの ために おいておく ものは？', ['にんじん', 'ケーキ', 'おにぎり'])

topic('dinner', '🦃', '世界《せかい》の クリスマス・ディナー', 'Christmas dinners', [
    'イギリスでは [七面鳥《しちめんちょう》|turkey]の ローストが 主役《しゅやく》。ローストポテトや [芽《め》キャベツ|Brussels sprouts]、ソーセージを ベーコンで まいた 「ピッグス・イン・ブランケッツ」も 食《た》べます。',
    'ポーランドの イブの 夕《ゆう》ごはんは なんと 12しゅるいの りょうり！ 肉《にく》は 食《た》べません。だれか 来《き》ても いいように、いすを 一つ 空《あ》けておきます。',
    'フランスは かきや チーズ、ドイツは [がちょう|goose]、メキシコは タマレス、オーストラリアは 海《うみ》の 近《ちか》くで バーベキュー！',
    'あなたの 家《いえ》の クリスマスは 何《なに》を 食《た》べる？',
], 'イギリスの クリスマス・ディナーの 主役《しゅやく》は？', ['七面鳥《しちめんちょう》', 'ラーメン', 'すし'])

topic('gingerbread', '🏠', 'ジンジャーブレッド', 'Gingerbread', [
    '[ジンジャーブレッド|gingerbread]は しょうがと シナモンが 入った クッキーです。',
    'ドイツでは クッキーで 小さな [家《いえ》|house]を 作《つく》ります。屋根《やね》には あまい アイシングの 雪《ゆき》と キャンディ。グリム童話《どうわ》の 「ヘンゼルと グレーテル」の おかしの 家《いえ》で 有名《ゆうめい》に なりました。',
    '人の かたちの [ジンジャーブレッドマン|gingerbread man]も 人気《にんき》。おはなしでは 「つかまえられるもんなら つかまえてみろ！」と にげて いきます。',
    'むかし イギリスの 女王《じょおう》は、お客《きゃく》さんに にた ジンジャーブレッドマンを 作《つく》らせたそうです。',
], 'ジンジャーブレッドで よく 作《つく》るのは？', ['家《いえ》と 人', '車と 船《ふね》', 'くつと ぼうし'])

topic('candy-cane', '🍭', 'キャンディケーン', 'Candy canes', [
    '[キャンディケーン|candy cane]は 赤と 白の しましまの つえの かたちの あめ。ペパーミントの あじが します。',
    '言《い》い伝《つた》えでは、むかし ドイツの 教会《きょうかい》で、うたの 先生が 子どもたちを しずかに させる ために 白い あめを くばったのが はじまり。',
    'ひつじかいの [つえ|a shepherd’s crook]の かたちに まげました。赤い しましまは あとから つきました。',
    'ツリーに かけたり、ホットチョコレートを まぜたり できます！',
], 'キャンディケーンの いろは？', ['赤と 白', '青と 黄色《きいろ》', 'みどりと 黒《くろ》'])

topic('cakes', '🎂', '世界《せかい》の クリスマスケーキ', 'Christmas cakes', [
    'フランスの [ブッシュ・ド・ノエル|bûche de Noël]は 「クリスマスの 丸太《まるた》」。木の かたちの チョコレートケーキです。',
    'ドイツの [シュトーレン|stollen]は 白い さとうを かけた パン。クリスマスまで 少《すこ》しずつ うすく 切《き》って 食《た》べます。',
    'イタリアの [パネトーネ|panettone]は たかくて ふわふわの パン。イギリスは ドライフルーツの ずっしり [フルーツケーキ|fruitcake]。',
    'いちごの ショートケーキは 日本の クリスマスの 味《あじ》。世界《せかい》では めずらしいんです！',
], '丸太《まるた》の かたちの ケーキの 国《くに》は？', ['フランス', '日本', 'ブラジル'])

topic('kfc', '🍗', '日本の ケンタッキー・クリスマス', 'KFC Christmas in Japan', [
    '日本では クリスマスに [フライドチキン|fried chicken]を 食《た》べる 家《いえ》が たくさん。じつは これは 日本だけの クリスマスの [ならわし|tradition]なんです！',
    '1970年、日本で はじめての ケンタッキーが 名古屋《なごや》に できました。店長《てんちょう》の 大河原《おおかわら》さんが クリスマスの パーティーに チキンを 売《う》ろうと 考《かんが》えました。',
    '1974年に 「クリスマスには ケンタッキー」の [コマーシャル|commercial]が 始《はじ》まって、日本中《にほんじゅう》に 広《ひろ》がりました。',
    '今《いま》は おみせの カーネルおじさんも サンタの ふくを きています。',
    'クリスマスの すごしかたは 国《くに》に よって ちがいます。イギリスの プディング、オーストラリアの ビーチで バーベキュー、そして 日本の チキンと いちごの ケーキ。日本だけの クリスマスが あるって、とても [すてき|cool]な ことだね！',
], 'クリスマスに ケンタッキーを 食《た》べるのは どこ？', ['日本だけ', '世界中《せかいじゅう》', 'アメリカだけ'])

# ------------------------------------------------------------------ うた
topic('carols', '🎶', 'キャロルを うたおう', 'Carol singing', [
    'クリスマスの うたを [キャロル|carol]と いいます。',
    'イギリスや アメリカでは、子どもや 大人が グループで 家《いえ》を まわって、ドアの 前《まえ》で キャロルを うたいます。これを [キャロリング|carolling]と いいます。',
    'うたって もらった 家《いえ》の 人は、おかしを くれたり、こまっている 人の ための お金《かね》を あつめたり します。',
    '日本でも 知《し》っている うた： 「ジングルベル」、「きよしこの夜《よる》」、「赤鼻《あかはな》の トナカイ」、「We Wish You a Merry Christmas」。',
], 'キャロリングでは 何《なに》を する？', ['家《いえ》の 前《まえ》で うたう', '雪《ゆき》で あそぶ', 'ケーキを 作《つく》る'])

topic('number-one', '🏆', 'クリスマス・ナンバーワン', 'Christmas number one', [
    'イギリスでは、クリスマスの 週《しゅう》に いちばん 人気《にんき》の 歌《うた》を [クリスマス・ナンバーワン|Christmas number one]と いいます。',
    'どの 歌《うた》が 1位《い》に なるか、国《くに》 じゅうで 予想《よそう》して もりあがります！',
    'ワム！の 「ラスト・クリスマス」は 1984年の 歌《うた》。ずっと 2位《い》でしたが、36年ごの 2021年に やっと 1位《い》に なりました。',
    'マライア・キャリーの 「All I Want for Christmas Is You」も 毎年《まいとし》 たくさん ながれます。',
], '「ラスト・クリスマス」が 1位《い》に なるまで 何年《なんねん》？', ['36年', '1年', '100年'])

# ------------------------------------------------------------------ サンタ
topic('st-nicholas', '⛪', '本当《ほんとう》の 聖《せい》ニコラス', 'The real St Nicholas', [
    'サンタクロースの もとに なった 人は、[聖《せい》ニコラス|Saint Nicholas]。1700年くらい 前《まえ》、今《いま》の トルコに いた やさしい 人です。',
    'こまっている 家《いえ》の まどから、こっそり [金貨《きんか》|gold coins]を 入れて あげました。金貨《きんか》は だんろで ほしていた くつしたに 入った と 言《い》われています。',
    'だから 今《いま》も くつしたに プレゼントを 入れるんです！',
    '12月6日は 「聖《せい》ニコラスの 日」。オランダなどでは この 日に プレゼントを もらいます。',
], '聖《せい》ニコラスが こっそり あげたのは？', ['金貨《きんか》', 'ゲーム', 'ねこ'])

topic('santa', '🎅', 'サンタクロースの たんじょう', 'How Santa was born', [
    'オランダでは 聖《せい》ニコラスを [シンタクラース|Sinterklaas]と よびます。オランダの 人が アメリカへ うつって、名前《なまえ》が 「サンタクロース」に なりました。',
    '1823年、アメリカの [詩《し》|poem]に、トナカイの そりで とんで えんとつから 入る サンタが 出てきました。',
    '赤い ふくに 白い ひげの サンタは、100年 くらい 前《まえ》の アメリカの 絵《え》や こうこくで 有名《ゆうめい》に なりました。',
    '日本では 「サンタさん」。イギリスでは [ファーザー・クリスマス|Father Christmas]とも よびます。',
], 'シンタクラースは どこの 国《くに》の よびかた？', ['オランダ', 'インド', 'エジプト'])

topic('reindeer', '🦌', '赤鼻《あかはな》の トナカイ ルドルフ', 'Rudolph', [
    '1939年、アメリカの デパートで はたらく ロバートさんが、子どもに くばる 本の ために [ルドルフ|Rudolph]の おはなしを 書《か》きました。',
    'ルドルフは 鼻《はな》が 赤く ピカピカ。みんなに わらわれて、なかまに 入れて もらえませんでした。',
    'ある きりの 夜《よる》、前《まえ》が 見えなくて サンタは こまりました。「ルドルフ、きみの 鼻《はな》で 道《みち》を てらして！」 ルドルフは そりの 先頭《せんとう》に たって、みんなの [ヒーロー|hero]に！',
    '人と ちがう ところは、だれかの やくに たつ [たからもの|treasure]。ちがいを わらうのは やめよう！',
], 'ルドルフの 鼻《はな》は 何《なに》の やくに たった？', ['きりの 夜《よる》に 道《みち》を てらした', 'ケーキを やいた', 'うたを うたった'])

topic('letters', '✉️', 'サンタへの 手紙《てがみ》', 'Letters to Santa', [
    '子どもたちは サンタさんに [手紙《てがみ》|a letter]を 書《か》きます。ほしい ものや、ことし がんばった ことを 書《か》きます。',
    'イギリスでは むかし、手紙《てがみ》を だんろで もやしました。けむりに のって 北極《ほっきょく》まで とどく と 言《い》われていました。',
    'カナダの サンタの [ゆうびん番号《ばんごう》|postal code]は 「H0H 0H0」。読《よ》むと 「ホー・ホー・ホー」！',
    'フィンランドの サンタクロース村《むら》には、毎年《まいとし》 世界中《せかいじゅう》から たくさんの 手紙《てがみ》が とどきます。',
], 'カナダの サンタの ゆうびん番号《ばんごう》の 読《よ》みかたは？', ['ホー・ホー・ホー', 'ワン・ツー・スリー', 'ハッピー・ハッピー'])

topic('north-pole', '🧝', '北極《ほっきょく》と おもちゃ工場《こうじょう》', 'The North Pole', [
    'サンタさんは [北極《ほっきょく》|the North Pole]に すんでいる と 言《い》われています。',
    'おもちゃ [工場《こうじょう》|workshop]では、小人《こびと》の [エルフ|elves]が 1年じゅう おもちゃを 作《つく》っています。おくさんの ミセス・クロースも いっしょです。',
    'じつは 北極《ほっきょく》には 土が ありません。海《うみ》の 上の ぶあつい こおりなんです！',
    'フィンランドの ロバニエミには 「サンタクロース村《むら》」が あって、本当《ほんとう》に サンタさんに 会《あ》えます。',
], 'おもちゃを 作《つく》る 小人《こびと》は？', ['エルフ', 'にんじゃ', 'ロボット'])

topic('befana', '🧹', 'サンタの なかまたち', 'Other gift-bringers', [
    'イタリアの [ベファーナ|Befana]は ほうきに のった やさしい おばあさん。1月5日の 夜《よる》に、いい 子には おかし、いたずらっ子には くろい 「すみの あめ」を くれます。',
    'ロシアの [ジェド・マロース|Ded Moroz]は 「しもの おじいさん」。まごむすめの スネグーラチカと いっしょに、お正月《しょうがつ》に プレゼントを くれます。',
    'アイスランドには 13人の 「ユールの 若者《わかもの》たち」。スプーンを なめる 子、ドアを バタンと しめる 子… いたずら好《ず》きだけど、まどの くつに 小さな プレゼントを 入れてくれます。',
    'ドイツの [クリストキント|Christkind]は 天使《てんし》のような 子ども。スペインでは 3人の 王《おう》さまが 1月6日に 来《き》ます。',
], 'ベファーナが のっているのは？', ['ほうき', '自転車《じてんしゃ》', 'くじら'])

# ------------------------------------------------------------------ かざり
topic('tree', '🎄', 'ツリーと かざり', 'Trees and decorations', [
    '[クリスマスツリー|Christmas tree]は ドイツから 広《ひろ》がりました。冬《ふゆ》でも みどりの 木は 「元気《げんき》」の しるしです。',
    'てっぺんには [星《ほし》|a star]か [天使《てんし》|an angel]。まるい [オーナメント|baubles]、きらきらの [モール|tinsel]、ライトを かざります。',
    'むかしは ろうそくを つけていました！ 1882年、アメリカで はじめて 電気《でんき》の ライトが ツリーに つきました。',
    'ノルウェーは 毎年《まいとし》 ロンドンに 大きな ツリーを プレゼントしています。',
], 'ツリーの てっぺんに かざるのは？', ['星《ほし》', 'くつ', 'かさ'])

topic('stockings', '🧦', 'くつした', 'Stockings', [
    'クリスマスイブの 夜《よる》、だんろや ベッドに [くつした|a stocking]を かけておきます。',
    '朝《あさ》 おきると、くつしたに 小さな プレゼントや おかしが いっぱい！',
    'イギリスでは くつしたの いちばん 下に [みかん|a tangerine]が 入っている ことが よく あります。聖《せい》ニコラスの 金貨《きんか》の 話《はなし》から 来《き》ている と 言《い》われています。',
    '大きな くつしたを えらぶ 子も いる かも…？',
], 'くつしたの 下に よく 入っている くだものは？', ['みかん', 'すいか', 'バナナ'])

topic('lights', '✨', 'イルミネーション', 'Christmas lights', [
    'クリスマスの 町は [ライト|lights]で きらきら。日本では [イルミネーション|illuminations]と いいます。',
    'ロンドンの 大きな 通《とお》りや、ニューヨークの 大きな ツリーは 世界中《せかいじゅう》で 有名《ゆうめい》です。',
    'アメリカでは 家《いえ》 ぜんぶを ライトで かざる 人も！ となりの 家《いえ》と きそう ことも あります。',
    '長崎県《ながさきけん》の ハウステンボスも 光《ひかり》の 町に なります。行《い》ったこと ある？',
], '日本では クリスマスの ライトを 何《なん》と いう？', ['イルミネーション', 'カーニバル', 'ピクニック'])

topic('snowman', '⛄', '雪《ゆき》だるま', 'Snowmen', [
    '[雪《ゆき》だるま|snowman]は 世界中《せかいじゅう》で 作《つく》ります。でも かたちが ちがいます！',
    '日本の 雪《ゆき》だるまは 玉《たま》が 2つ。だるまの かたちです。',
    'イギリスや アメリカの [スノーマン|snowman]は 玉《たま》が 3つ。鼻《はな》は にんじん、目は 石や すみ、ぼうしと マフラーを つけます。',
    'イギリスでは 絵本《えほん》の 「スノーマン」の アニメを 毎年《まいとし》 クリスマスに 見る 人が 多《おお》いです。',
], 'イギリスの スノーマンの 鼻《はな》は？', ['にんじん', 'バナナ', 'きゅうり'])

# ------------------------------------------------------------------ ならわし
topic('advent', '📅', 'アドベントカレンダー', 'Advent calendars', [
    '[アドベントカレンダー|advent calendar]は クリスマスまで 毎日《まいにち》 1つずつ まどを あける カレンダー。12月1日から 24日まで です。',
    'まどの 中には チョコレートや 小さな おもちゃ、絵《え》が 入っています。',
    'ドイツで 生まれて、100年 くらい 前《まえ》に はじめて いんさつされました。',
    'このボードにも アドベントカレンダーが あるよ！ 毎日《まいにち》 あけて、ツリーの かざりを あつめよう。',
], 'アドベントカレンダーは 何日《なんにち》から あける？', ['12月1日', '12月25日', '1月1日'])

topic('crackers', '🎉', 'クリスマス・クラッカー', 'Christmas crackers', [
    'イギリスの クリスマスに かかせない [クラッカー|cracker]。キャンディの かたちの 紙《かみ》の つつです。',
    '2人で 両《りょう》はしを もって ひっぱると… 「パン！」 大きい ほうを とった 人の かち！',
    '中には 紙《かみ》の [王冠《おうかん》|crown]と 小さな おもちゃと [ジョーク|a joke]。みんな 王冠《おうかん》を かぶって ごはんを 食《た》べます。',
    '1847年ごろ ロンドンの おかし屋《や》さん、トム・スミスさんが 考《かんが》えました。ジョークは わざと つまらない のが おやくそく！',
], 'クラッカーの 中に 入っている ぼうしは？', ['紙《かみ》の 王冠《おうかん》', 'ヘルメット', 'むぎわらぼうし'])

topic('cards', '💌', 'クリスマスカード', 'Christmas cards', [
    '日本の ねんがじょうの ように、世界《せかい》では 12月に [クリスマスカード|Christmas card]を おくります。',
    'はじめての クリスマスカードは 1843年、イギリスの ヘンリー・コールさんが 作《つく》りました。いそがしくて 手紙《てがみ》を 書《か》く 時間《じかん》が なかったから！',
    'もらった カードは たなや ひもに かざって、へやを にぎやかに します。',
    '英語《えいご》で 「Merry Christmas!」と 書《か》いて、だれかに おくって みよう！',
], 'はじめての クリスマスカードは どこの 国《くに》？', ['イギリス', 'ブラジル', '中国《ちゅうごく》'])

topic('christmas-day', '🕰️', 'クリスマスの 一日', 'Christmas Day', [
    'イギリスの ある 家族《かぞく》の [クリスマスの 日|Christmas Day]を のぞいて みよう！',
    '6:30　子どもたちが 早おき！ ベッドの [くつした|stocking]の 中を チェック。',
    '8:00　ツリーの 下の [プレゼント|presents]を あける。',
    '11:00　おじいちゃんと おばあちゃんが 来《く》る。',
    '13:00　クリスマス・[ディナー|dinner]！ クラッカーを パン！ 紙《かみ》の 王冠《おうかん》を かぶって 食《た》べる。',
    '15:00　テレビで 王さまの クリスマスの [スピーチ|speech]を 見る。',
    '16:00　家族《かぞく》で ボードゲーム。外《そと》に さんぽに 行《い》く 家族《かぞく》も。',
    '19:00　ソファで チョコと クリスマスえいが。おなか いっぱい… おやすみなさい！',
], '15:00に テレビで 見るのは？', ['王さまの スピーチ', 'サッカーの しあい', 'アニメ'])

topic('boxing-day', '📦', 'ボクシング・デー', 'Boxing Day', [
    '12月26日は イギリスなどの おやすみ、[ボクシング・デー|Boxing Day]。でも ボクシングの 日では ありません！',
    'むかし、はたらいて くれた 人に プレゼントを [はこ|box]に 入れて わたした ことから、この 名前《なまえ》に なりました。',
    '今《いま》は 大《おお》きな [セール|sale]の 日。おみせが とても こみます。',
    'サッカーの しあいを 見たり、家族《かぞく》で さんぽしたり。クリスマスの ごちそうの つぎの 日に、ゆっくり すごします。',
], 'ボクシング・デーの 「ボックス」の いみは？', ['はこ', 'たたかい', 'いぬ'])

topic('secret-santa', '🎁', 'シークレット・サンタ', 'Secret Santa', [
    '[シークレット・サンタ|Secret Santa]は クラスや 会社《かいしゃ》で する プレゼント こうかんです。',
    'まず くじで 名前《なまえ》を ひきます。ひいた 人に、[ひみつ|secret]で プレゼントを えらびます。',
    'だれが くれたかは ないしょ！ 「だれかな？」と 考《かんが》えるのが 楽《たの》しい。',
    'ねだんを 決《き》めて おくのが ルール。日本の 「プレゼント こうかん」に にているね。',
], 'シークレット・サンタで ひみつに するのは？', ['だれが あげたか', 'プレゼントの いろ', 'クリスマスの 日'])

topic('pantomime', '🎭', 'パントマイム', 'Pantomimes', [
    'イギリスの 冬《ふゆ》の お楽《たの》しみは [パントマイム|pantomime]（パント）。家族《かぞく》で 見に いく おもしろい おしばいです。',
    '「シンデレラ」や 「アラジン」の おはなしを、歌《うた》と ダンスと ジョークで 楽《たの》しく します。',
    'おばさん役《やく》の 「デイム」は、男の 人が はでな ドレスで やります。',
    'お客《きゃく》さんも さけびます！ 「He’s behind you!（うしろに いるよ！）」 「Oh no it isn’t!」 「Oh yes it is!」',
], 'パントで お客《きゃく》さんが さけぶ ことばは？', ['He’s behind you!', 'Good night!', 'I’m hungry!'])

topic('movies', '🍿', 'クリスマスえいが', 'Christmas movies', [
    'クリスマスは 家族《かぞく》で [えいが|movies]を 見る 季節《きせつ》でも あります。',
    '「ホーム・アローン」は 一人で るすばんを する 男の子が、どろぼうを やっつける おはなし。',
    '「ポーラー・エクスプレス」は 北極《ほっきょく》へ むかう ふしぎな 汽車《きしゃ》。「グリンチ」は クリスマスが きらいな みどりの グリンチの おはなし。',
    'イギリスの 「クリスマス・キャロル」は、いじわるな スクルージが やさしく なる 古《ふる》い おはなしです。',
], 'クリスマスが きらいな みどりの キャラクターは？', ['グリンチ', 'ルドルフ', 'スノーマン'])

topic('new-year', '🎆', 'お正月《しょうがつ》と クリスマスは 反対《はんたい》？', 'New Year vs Christmas', [
    'イギリスや アメリカの クリスマスは 家族《かぞく》の 日。おじいちゃん おばあちゃんの 家《いえ》に 集《あつ》まって、ごちそうを 食《た》べます。日本の お正月《しょうがつ》に にているね！',
    '大みそかの 夜《よる》は [友《とも》だち|friends]と パーティー！ カウントダウンと [花火《はなび》|fireworks]で もりあがります。日本の クリスマスに にているね！',
    'つまり 日本と 西洋《せいよう》は 反対《はんたい》なんです。',
    '1月2日には もう 学校や しごとが 始《はじ》まる 国《くに》も 多《おお》いです。',
], 'イギリスの クリスマスは だれと すごす？', ['家族《かぞく》', 'せんせい', 'だれとも すごさない'])

# ------------------------------------------------------------------ 世界の クリスマス
topic('summer', '🏖️', '夏《なつ》の クリスマス', 'Christmas in summer', [
    'オーストラリアや ニュージーランド、ブラジルでは、クリスマスは [夏《なつ》|summer]！ 地球《ちきゅう》の 南《みなみ》がわは きせつが 反対《はんたい》です。',
    'サンタさんが サーフィンを したり、[ビーチ|the beach]で バーベキューを したり。',
    'デザートは つめたい フルーツの ケーキ 「パブロバ」。',
    '雪《ゆき》の ない あつい クリスマス、行《い》ってみたい？',
], 'オーストラリアの クリスマスの きせつは？', ['夏《なつ》', '冬《ふゆ》', 'つゆ'])

topic('market', '🎪', 'クリスマス・マーケット', 'Christmas markets', [
    'ドイツの 町には 11月の おわりから [クリスマス・マーケット|Christmas market]が 出ます。',
    '小さな 木の 小屋《こや》が ならんで、オーナメントや おもちゃ、ジンジャーブレッドを 売《う》っています。',
    'あたたかい のみものや、大きな ソーセージも おいしい！',
    'ドレスデンの マーケットは 500年 いじょう つづいています。日本でも 東京《とうきょう》や 横浜《よこはま》などで ひらかれます。',
], 'クリスマス・マーケットが 有名《ゆうめい》な 国《くに》は？', ['ドイツ', 'エジプト', 'インドネシア'])

topic('philippines', '⭐', 'フィリピンの クリスマス', 'Christmas in the Philippines', [
    'フィリピンの クリスマスは 世界《せかい》で いちばん 長《なが》い！ なんと [9月|September]から 始《はじ》まります。',
    '町には 星《ほし》の かたちの ランタン [パロル|parol]が たくさん かざられます。',
    '12月16日から 24日まで、朝《あさ》 早く 教会《きょうかい》に 行《い》く 人が たくさん います。',
    'イブの 夜《よる》は 家族《かぞく》で 大《おお》ごちそうの 「ノチェ・ブエナ」。',
], 'フィリピンの クリスマスは 何月《なんがつ》から？', ['9月', '12月25日', '3月'])

topic('ethiopia-russia', '🗓️', '1月7日の クリスマス', 'Christmas on 7 January', [
    'エチオピアや ロシアなどでは、クリスマスは [1月7日|January 7th]！',
    '教会《きょうかい》が むかしの カレンダーを つかっているので、日にちが ずれるんです。',
    'エチオピアでは 「ガンナ」と いい、白い ふくを きて 教会《きょうかい》に 行《い》きます。ホッケーのような ゲームも します。',
    'ロシアでは プレゼントは お正月《しょうがつ》。ジェド・マロースが もってきて、ツリーも お正月《しょうがつ》の ための ものです。',
], 'エチオピアや ロシアの クリスマスは？', ['1月7日', '7月1日', '12月1日'])

topic('lucia', '🕯️', 'スウェーデンの ルシア祭《さい》', 'St Lucia Day', [
    'スウェーデンの 12月13日は [ルシア祭《さい》|St Lucia Day]。',
    '白い ドレスの 女の子が、頭《あたま》に [ろうそく|candles]の かんむりを のせて うたいながら あるきます。',
    'スウェーデンの 冬《ふゆ》は 夜《よる》が とても 長《なが》い。ルシアは 「光《ひかり》」を はこぶ 人です。',
    'サフランの 黄色《きいろ》い パン 「ルッセカット」を 食《た》べます。',
], 'ルシアが 頭《あたま》に のせるのは？', ['ろうそくの かんむり', 'みかん', 'ねこ'])

topic('nagasaki', '⛪', '長崎《ながさき》と クリスマス', 'Nagasaki and Christmas', [
    '長崎《ながさき》は むかしから 外国《がいこく》と つながっていた 町。だから [教会《きょうかい》|churches]が たくさん あります。',
    '大浦天主堂《おおうらてんしゅどう》は 1864年に できた、日本で いちばん 古《ふる》い 教会《きょうかい》です。教会《きょうかい》で ただ一つの [国宝《こくほう》|national treasure]で、世界遺産《せかいいさん》でも あります。',
    'クリスマスには 長崎《ながさき》の 教会《きょうかい》に きれいな かざりが つきます。',
    '長崎県《ながさきけん》には ハウステンボスの イルミネーションも。長崎《ながさき》は クリスマスに ぴったりの 町だね！',
], '大浦天主堂《おおうらてんしゅどう》は どんな 教会《きょうかい》？', ['日本で いちばん 古《ふる》い', '日本で いちばん 新《あたら》しい', '海《うみ》の 中に ある'])

topic('nativity', '🌟', 'クリスマスの おはなし', 'The Christmas story', [
    'クリスマスは キリスト教《きょう》の 人たちが、[イエス|Jesus]の たんじょうを おいわいする 日です。',
    'おはなしでは、マリアと ヨセフが ベツレヘムの 町に 行《い》きました。とまる へやが なく、うまごやで 赤ちゃんが 生まれました。',
    '天使《てんし》が ひつじかいに 知《し》らせ、空の 明《あか》るい [星《ほし》|star]を 見た 3人の 博士《はかせ》が、おくりものを もって 会《あ》いに きました。',
    'イギリスの 学校では、子どもたちが この おはなしの げきを します。ツリーの てっぺんの 星《ほし》は この 星《ほし》なんです。',
], '3人の 博士《はかせ》を 案内《あんない》したのは？', ['明《あか》るい 星《ほし》', 'トナカイ', 'でんしゃ'])

topic('winter-festivals', '🍊', '冬《ふゆ》の いろいろな おまつり', 'Other winter festivals', [
    '12月21日ごろは 1年で 昼《ひる》が いちばん 短《みじか》い 日、[冬至《とうじ》|the winter solstice]。日本では [ゆずゆ|a yuzu bath]に 入って、かぼちゃを 食《た》べます。',
    'むかしの ヨーロッパでは 冬至《とうじ》に 「ユール」の おまつり。大きな 丸太《まるた》を もやして、明《あか》るい 春《はる》を まちました。',
    'ユダヤ教《きょう》の [ハヌカ|Hanukkah]は 八日間《ようかかん》の 光《ひかり》の おまつり。毎《まい》ばん ろうそくを 1本ずつ ふやします。',
    'クリスマスの かざりや 丸太《まるた》の ケーキは、こんな 古《ふる》い おまつりとも つながっています。',
], '冬至《とうじ》に 日本で 入る おふろは？', ['ゆずゆ', 'ミルクぶろ', 'コーラぶろ'])

# ------------------------------------------------------------------ English (for the teacher)
# id: (paragraphs, question, choices in the same order as the Japanese - the first is right)
EN = {
'pudding': ([
  "The traditional British Christmas dessert is Christmas pudding: a dark, round pudding packed with dried fruit.",
  "It's made weeks before Christmas. Everyone in the family takes a turn stirring the mixture and makes a wish.",
  "In the old days a coin was hidden inside. Whoever found the coin would have good luck in the new year!",
  "Before eating, brandy is poured over it and set alight. Blue flames flicker over the pudding and everyone goes \"Wow!\"",
], 'What do people do to the pudding before eating it?', ['Set it on fire', 'Freeze it', 'Throw cream at it']),
'mince-pie': ([
  "On Christmas Eve, children in the UK leave out a mince pie and a glass of milk as a thank-you treat for Santa.",
  "Mince pies are little pies filled with dried fruit. Long ago they really had meat in them!",
  "They also leave a carrot for the reindeer. In the morning, half the pie might be gone and the carrot nibbled!",
  "In America, cookies and milk are the favourite.",
], 'What do children leave out for the reindeer?', ['A carrot', 'Cake', 'A rice ball']),
'dinner': ([
  "In the UK, roast turkey is the star of Christmas dinner, with roast potatoes, Brussels sprouts and \"pigs in blankets\" (sausages wrapped in bacon).",
  "In Poland, Christmas Eve dinner has twelve dishes and no meat. An empty chair is left at the table in case someone unexpected arrives.",
  "France has oysters and cheese, Germany has roast goose, Mexico has tamales, and Australia has a barbecue near the beach!",
  "What does your family eat at Christmas?",
], "What's the star of a British Christmas dinner?", ['Turkey', 'Ramen', 'Sushi']),
'gingerbread': ([
  "Gingerbread is a biscuit flavoured with ginger and cinnamon.",
  "In Germany people build little houses out of it, with sweet icing snow and sweets on the roof. They became famous thanks to the gingerbread house in the Grimms' fairy tale Hansel and Gretel.",
  "Gingerbread men are popular too. In the story, the gingerbread man runs away shouting \"Run, run, as fast as you can! You can't catch me!\"",
  "Long ago an English queen is said to have had gingerbread men made to look like her guests.",
], 'What is often made out of gingerbread?', ['Houses and people', 'Cars and boats', 'Shoes and hats']),
'candy-cane': ([
  "A candy cane is a red-and-white striped sweet shaped like a walking stick. It tastes of peppermint.",
  "Legend says it started long ago in a German church, when a choirmaster handed out white sugar sticks to keep the children quiet.",
  "They were bent into the shape of a shepherd's crook. The red stripes came later.",
  "You can hang them on the tree or stir hot chocolate with them!",
], 'What colours are candy canes?', ['Red and white', 'Blue and yellow', 'Green and black']),
'cakes': ([
  "France's bûche de Noël means \"Christmas log\": a chocolate cake shaped like a log.",
  "Germany's stollen is a fruit bread covered in white sugar. People cut thin slices and eat a little at a time until Christmas.",
  "Italy's panettone is a tall, fluffy bread. The UK has a heavy fruitcake full of dried fruit.",
  "Strawberry shortcake is the taste of Christmas in Japan, and it's quite rare in the rest of the world!",
], 'Which country has the log-shaped cake?', ['France', 'Japan', 'Brazil']),
'kfc': ([
  "In Japan, lots of families eat fried chicken at Christmas. In fact, this is a Christmas tradition all of Japan's own!",
  "In 1970 Japan's first KFC opened in Nagoya. The manager, Mr Okawara, had the idea of selling chicken for Christmas parties.",
  "In 1974 the \"Kentucky for Christmas\" adverts began, and the idea spread all over Japan.",
  "Today even the Colonel statues outside the shops wear Santa outfits.",
  "Christmas is celebrated differently in every country: pudding in the UK, beach barbecues in Australia, and chicken and strawberry cake in Japan. It's really cool that Japan has its very own Christmas!",
], 'Where do people eat KFC at Christmas?', ['Only in Japan', 'All over the world', 'Only in America']),
'carols': ([
  "Christmas songs are called carols.",
  "In the UK and America, groups of children and adults go from house to house singing carols at people's doors. This is called carolling.",
  "The people who listen might give them sweets, or donate money for people in need.",
  "Songs you might know in Japan: Jingle Bells, Silent Night, Rudolph the Red-Nosed Reindeer, and We Wish You a Merry Christmas.",
], 'What do people do when they go carolling?', ['Sing in front of houses', 'Play in the snow', 'Make cakes']),
'number-one': ([
  "In the UK, the most popular song in Christmas week is called the Christmas number one.",
  "The whole country guesses which song will reach number one, and it's a big deal!",
  "Wham!'s \"Last Christmas\" came out in 1984. It was stuck at number two for years, and only reached number one 36 years later, in 2021.",
  "Mariah Carey's \"All I Want for Christmas Is You\" is also played everywhere every year.",
], 'How long did "Last Christmas" take to reach number one?', ['36 years', '1 year', '100 years']),
'st-nicholas': ([
  "The person Santa Claus is based on is Saint Nicholas, a kind man who lived about 1,700 years ago in what is now Turkey.",
  "He secretly dropped gold coins through the window of a family in need. It's said the coins landed in stockings drying by the fire.",
  "That's why we still put presents in stockings today!",
  "6 December is St Nicholas Day. In the Netherlands and some other countries, children get presents on this day.",
], 'What did St Nicholas secretly give?', ['Gold coins', 'Video games', 'A cat']),
'santa': ([
  "In the Netherlands, St Nicholas is called Sinterklaas. When Dutch people moved to America, the name became \"Santa Claus\".",
  "In 1823 an American poem described Santa flying in a reindeer sleigh and coming down the chimney.",
  "Santa in a red suit with a white beard became famous through American pictures and adverts about 100 years ago.",
  "In Japan he's \"Santa-san\". In the UK he's also called Father Christmas.",
], 'Which country calls him Sinterklaas?', ['The Netherlands', 'India', 'Egypt']),
'reindeer': ([
  "In 1939 Robert May, who worked at an American department store, wrote the story of Rudolph for a book the store gave away to children.",
  "Rudolph had a shiny red nose. The other reindeer laughed at him and wouldn't let him join in.",
  "One foggy night Santa couldn't see where he was going. \"Rudolph, light the way with your nose!\" Rudolph led the sleigh and became everyone's hero!",
  "The things that make us different are treasures that can help others. Let's not laugh at people for being different!",
], "How did Rudolph's nose help?", ['It lit the way on a foggy night', 'It baked a cake', 'It sang a song']),
'letters': ([
  "Children write letters to Santa about what they'd like, and things they worked hard at this year.",
  "In the UK, children used to burn their letters in the fireplace. People said the smoke would carry them to the North Pole.",
  "Santa's postcode in Canada is \"H0H 0H0\". Read it out loud: \"Ho ho ho\"!",
  "Santa Claus Village in Finland gets lots of letters from all over the world every year.",
], "How do you read Santa's Canadian postcode?", ['Ho ho ho', 'One two three', 'Happy happy']),
'north-pole': ([
  "Santa is said to live at the North Pole.",
  "In his workshop, elves make toys all year round, together with Mrs Claus.",
  "Actually, the North Pole has no land. It's thick ice floating on the sea!",
  "In Rovaniemi, Finland, there's a Santa Claus Village where you can really meet Santa.",
], 'Who are the little helpers who make the toys?', ['Elves', 'Ninjas', 'Robots']),
'befana': ([
  "Italy's Befana is a kind old woman who rides a broomstick. On the night of 5 January she brings sweets to good children, and black \"coal\" candy to naughty ones.",
  "Russia's Ded Moroz means \"Grandfather Frost\". With his granddaughter Snegurochka, he brings presents at New Year.",
  "Iceland has thirteen Yule Lads: one licks spoons, one slams doors... They're cheeky, but they put little presents in children's shoes left on the windowsill.",
  "Germany has the Christkind, an angel-like child. In Spain, the Three Kings come on 6 January.",
], 'What does Befana ride?', ['A broomstick', 'A bicycle', 'A whale']),
'tree': ([
  "The Christmas tree tradition spread from Germany. Trees that stay green in winter are a sign of life.",
  "On top goes a star or an angel. Round baubles, shiny tinsel and lights decorate the branches.",
  "Long ago people used real candles! In 1882 electric lights were put on a Christmas tree for the first time, in America.",
  "Every year Norway gives London a big Christmas tree as a present.",
], 'What goes on top of the tree?', ['A star', 'A shoe', 'An umbrella']),
'stockings': ([
  "On Christmas Eve, children hang a stocking by the fireplace or on their bed.",
  "In the morning, the stocking is full of little presents and sweets!",
  "In the UK there's often a tangerine at the very bottom. People say this comes from the story of St Nicholas's gold coins.",
  "Some children might choose a really big stocking...",
], "What fruit is often at the bottom of the stocking?", ['A tangerine', 'A watermelon', 'A banana']),
'lights': ([
  "At Christmas, towns sparkle with lights. In Japan they're called \"illuminations\".",
  "The lights on London's big shopping streets and the giant tree in New York are famous all over the world.",
  "In America, some people cover their whole house in lights, and neighbours sometimes compete!",
  "Huis Ten Bosch in Nagasaki Prefecture turns into a town of light too. Have you been?",
], 'What are Christmas lights called in Japan?', ['Illuminations', 'Carnival', 'Picnic']),
'snowman': ([
  "People build snowmen all over the world, but their shapes are different!",
  "A Japanese yukidaruma has two balls, shaped like a daruma doll.",
  "A British or American snowman has three balls, a carrot nose, eyes made of stones or coal, a hat and a scarf.",
  "In the UK, lots of people watch the animated film The Snowman, based on the picture book, every Christmas.",
], "What's a British snowman's nose made of?", ['A carrot', 'A banana', 'A cucumber']),
'advent': ([
  "An advent calendar lets you open one little door every day until Christmas, from 1 to 24 December.",
  "Behind the doors are chocolates, little toys or pictures.",
  "It started in Germany, and the first printed ones appeared about 100 years ago.",
  "This board has an advent calendar too! Open it every day to collect decorations for your tree.",
], 'What day do you start opening an advent calendar?', ['1 December', '25 December', '1 January']),
'crackers': ([
  "Christmas crackers are a must at a British Christmas: paper tubes shaped like a big sweet.",
  "Two people each hold one end and pull... BANG! Whoever gets the bigger piece wins!",
  "Inside are a paper crown, a little toy and a joke. Everyone wears their crown during dinner.",
  "They were invented around 1847 by Tom Smith, a London sweet maker. The jokes are always terrible on purpose!",
], 'What kind of hat is inside a cracker?', ['A paper crown', 'A helmet', 'A straw hat']),
'cards': ([
  "Like nengajo New Year cards in Japan, people around the world send Christmas cards in December.",
  "The first Christmas card was made in 1843 by Henry Cole in England, because he was too busy to write letters!",
  "Cards people receive are put on shelves or hung on string to brighten up the room.",
  "Try writing \"Merry Christmas!\" in English and sending a card to someone!",
], 'Which country made the first Christmas card?', ['The UK', 'Brazil', 'China']),
'christmas-day': ([
  "Let's take a peek at Christmas Day with a family in the UK!",
  "6:30  The children are up early! They check their stockings at the end of the bed.",
  "8:00  Opening the presents under the tree.",
  "11:00  Grandma and Grandpa arrive.",
  "13:00  Christmas dinner! Crackers go BANG, and everyone eats wearing paper crowns.",
  "15:00  Watching the King's Christmas speech on TV.",
  "16:00  Board games with the family. Some families go out for a walk.",
  "19:00  Chocolates and a Christmas movie on the sofa. So full... good night!",
], 'What do people watch on TV at 3pm?', ["The King's speech", 'A football match', 'Anime']),
'boxing-day': ([
  "26 December is a holiday in the UK and some other countries, called Boxing Day. But it's not a day for boxing!",
  "The name comes from the old custom of giving presents in boxes to people who worked for you.",
  "Today it's a big sale day, and the shops are really busy.",
  "People watch football or go for family walks, taking it easy the day after the big Christmas feast.",
], 'What does the "box" in Boxing Day mean?', ['A box', 'A fight', 'A dog']),
'secret-santa': ([
  "Secret Santa is a present swap done in classes or at work.",
  "First everyone draws a name. Then you secretly choose a present for the person you drew.",
  "Nobody knows who gave which present! Guessing \"who could it be?\" is the fun part.",
  "There's usually a price limit. It's like a Japanese \"present koukan\" swap.",
], 'In Secret Santa, what is kept secret?', ['Who gave the present', 'The colour of the present', 'The date of Christmas']),
'pantomime': ([
  "A favourite British winter treat is the pantomime (\"panto\"): a funny play families go to see together.",
  "Stories like Cinderella or Aladdin are told with songs, dancing and jokes.",
  "The \"Dame\", a silly old lady character, is played by a man in a flashy dress.",
  "The audience shouts too! \"He's behind you!\" \"Oh no it isn't!\" \"Oh yes it is!\"",
], 'What does the panto audience shout?', ["He's behind you!", 'Good night!', "I'm hungry!"]),
'movies': ([
  "Christmas is also the season for watching films with the family.",
  "Home Alone is about a boy left home alone who stops two burglars.",
  "The Polar Express is about a magical train to the North Pole. The Grinch is about a green creature who hates Christmas.",
  "Britain's A Christmas Carol is an old story about mean old Scrooge learning to be kind.",
], 'Which green character hates Christmas?', ['The Grinch', 'Rudolph', 'The Snowman']),
'new-year': ([
  "In the UK and America, Christmas is a family day. Everyone gathers at grandma and grandpa's house for a big meal. Just like Japanese New Year!",
  "New Year's Eve is a party with friends, with a countdown and fireworks. Just like Christmas in Japan!",
  "So Japan and the West are the opposite way round.",
  "In many countries, school and work start again on 2 January.",
], 'Who do British people spend Christmas with?', ['Family', 'Teachers', 'Nobody']),
'summer': ([
  "In Australia, New Zealand and Brazil, Christmas is in summer! In the southern half of the world, the seasons are the other way round.",
  "Santa goes surfing, and people have barbecues on the beach.",
  "Dessert is pavlova, a cold meringue cake topped with fruit.",
  "Would you like a hot Christmas with no snow?",
], 'What season is Christmas in Australia?', ['Summer', 'Winter', 'The rainy season']),
'market': ([
  "From the end of November, German towns have Christmas markets.",
  "Rows of little wooden huts sell decorations, toys and gingerbread.",
  "Warm drinks and big sausages are delicious too!",
  "Dresden's market has been going for more than 500 years. Japan has Christmas markets too, in places like Tokyo and Yokohama.",
], 'Which country is famous for Christmas markets?', ['Germany', 'Egypt', 'Indonesia']),
'philippines': ([
  "The Philippines has the longest Christmas in the world! It starts in September.",
  "Towns are decorated with lots of star-shaped lanterns called parol.",
  "From 16 to 24 December, many people go to church early in the morning.",
  "On Christmas Eve families share a big feast called Noche Buena.",
], 'When does Christmas start in the Philippines?', ['September', '25 December', 'March']),
'ethiopia-russia': ([
  "In Ethiopia, Russia and some other countries, Christmas is on 7 January!",
  "Their churches use an old calendar, so the date is different.",
  "In Ethiopia it's called Genna. People wear white and go to church, and play a game a bit like hockey.",
  "In Russia, presents come at New Year. Ded Moroz brings them, and the tree is a New Year tree.",
], 'When is Christmas in Ethiopia and Russia?', ['7 January', '1 July', '1 December']),
'lucia': ([
  "In Sweden, 13 December is St Lucia Day.",
  "A girl in a white dress walks in a procession, singing, with a crown of candles on her head.",
  "Swedish winter nights are very long. Lucia is the one who brings light.",
  "People eat yellow saffron buns called lussekatter.",
], 'What does Lucia wear on her head?', ['A crown of candles', 'A tangerine', 'A cat']),
'nagasaki': ([
  "Nagasaki has been connected to other countries for a long time, so it has lots of churches.",
  "Oura Church, built in 1864, is the oldest church in Japan. It's the only church that's a National Treasure, and it's a World Heritage Site too.",
  "At Christmas, Nagasaki's churches are beautifully decorated.",
  "Nagasaki Prefecture also has the Huis Ten Bosch illuminations. Nagasaki is a perfect city for Christmas!",
], 'What kind of church is Oura Church?', ['The oldest in Japan', 'The newest in Japan', 'One under the sea']),
'nativity': ([
  "Christmas is the day Christians celebrate the birth of Jesus.",
  "In the story, Mary and Joseph travelled to the town of Bethlehem. There was no room for them to stay, so the baby was born in a stable.",
  "Angels told the shepherds, and three wise men followed a bright star in the sky to visit him with gifts.",
  "In British schools, children act out this story in a nativity play. The star on top of the Christmas tree is this star.",
], 'What guided the three wise men?', ['A bright star', 'A reindeer', 'A train']),
'winter-festivals': ([
  "Around 21 December is the winter solstice, the shortest day of the year. In Japan people take a yuzu bath and eat pumpkin.",
  "Long ago in Europe there was a festival called Yule at the solstice. People burned a big log and waited for the bright spring.",
  "Hanukkah is a Jewish festival of light lasting eight days. One more candle is lit each night.",
  "Christmas decorations and the log cake are connected to these old festivals too.",
], 'What bath do people in Japan take at the winter solstice?', ['A yuzu bath', 'A milk bath', 'A cola bath']),
}
for t in T:
    text, q, choices = EN[t['id']]
    t['text_en'], t['q_en'], t['choices_en'] = text, q, choices

# ------------------------------------------------------------------ write
out = os.path.join(os.path.dirname(__file__), '..', 'public', 'data', 'learn', 'christmas.json')
os.makedirs(os.path.dirname(out), exist_ok=True)
ranks = [
    {'at': 0, 'name': 'みならい エルフ', 'en': 'Apprentice Elf', 'icon': '🧝'},
    {'at': 5, 'name': 'いちにんまえ エルフ', 'en': 'Elf', 'icon': '🎁'},
    {'at': 12, 'name': 'クリスマス はかせ', 'en': 'Christmas Professor', 'icon': '🎓'},
    {'at': 24, 'name': 'クリスマス マスター', 'en': 'Christmas Master', 'icon': '👑'},
    {'at': len(T), 'name': 'でんせつの クリスマス マスター', 'en': 'Legendary Christmas Master', 'icon': '🌟'},
]
ending = {
    'title': 'メリー・クリスマス！',
    'text': [
        'みなさんへ',
        'この 本で、世界《せかい》の いろいろな クリスマスを 知《し》りましたね。',
        '先生に とって クリスマスは、1年の いやな ことを わすれて、みんなに やさしく する 時間《じかん》です。まわりの 人を 大切《たいせつ》に して、えがおを とどける。さむさなんて へっちゃら！ 自分《じぶん》の ことより、だれかを よろこばせる ことに ちょうせんする チャンスです。',
        'では、あなたに とって クリスマスは なんですか？ 家族《かぞく》と すごす 日？ だれかに やさしく する 日？ それとも、プレゼントと ホットチョコと クリスマスえいがの 日？ こたえに まちがいは ありません。',
        'クリスマスを おいわいする 人も、しない 人も、みんなが すてきな ふゆやすみを すごせますように。',
    ],
    'text_en': [
        'To all of you,',
        'In this book, you have discovered what Christmas means to people all around the world.',
        "To me, Christmas is a time to forget the troubles of the year and be friendly to everyone: to love the people around you, spread some joy, and not worry about the cold! It's a chance to really put yourself out there, think of others before yourself, and make someone else happy.",
        "So now that you know what Christmas means around the world, and to me, what does it mean to you? A day with your family? A day for being kind? Or a day for presents, hot chocolate and Christmas movies? There's no wrong answer.",
        'Whether you celebrate Christmas or not, I hope you all have a wonderful winter vacation.',
    ],
    'sign': 'マーク先生より',
    'sign_en': 'From Mark-sensei',
}
json.dump({'title': 'クリスマス はかせ', 'ranks': ranks, 'topics': T, 'ending': ending}, open(out, 'w'), ensure_ascii=False, indent=1)
print(len(T), 'topics ->', os.path.normpath(out))
