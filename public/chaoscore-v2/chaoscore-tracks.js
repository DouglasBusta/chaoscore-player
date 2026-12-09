// #chaoscore: the album the LOOK APP floating player plays (look-player.js) and the album page lists.
// People are { name, ig } so every credit can link to the Instagram profile.
(function () {
  var DB = { name: "Douglas Busta", ig: "douglasbusta_uzi" };
  var RED = { name: "39Redboy", ig: "39redboy" };
  var GADOR = { name: "Gador", ig: "ohmygador" };
  var DEFFY = { name: "Deffy", ig: "dd_deffy" };
  function credits(extra) {
    extra = extra || {};
    return [
      { role: "Testo", people: extra.lyrics || [DB] },
      { role: "Produzione e composizione", people: extra.produced || [DB] },
      { role: "Registrazione", people: [DB] },
      { role: "Mix e master", people: [DB] }
    ];
  }
  function t(number, title, file, extra, artists) {
    return { number: number, title: title, artists: artists || ["Douglas Busta"], src: "/audio-flac/" + file + ".flac", credits: credits(extra) };
  }
  window.CHAOSCORE_ALBUM = {
    title: "#chaoscore",
    artist: "Douglas Busta",
    cover: "/chaoscore-cover.png",
    page: "/chaoscore/player",
    coverBy: { name: "Matteo Mazzetti", ig: "tuma.zz" },
    label: { name: "KYMA Label", ig: "kyma_label" }
  };
  window.CHAOSCORE_TRACKS = [
    t("01", "banale", "01-banale"),
    t("02", "STAR II", "02-star-ii"),
    t("03", "stella vera reale.wav", "03-stella-vera-reale"),
    t("04", "so ki 6... ft. 39Redboy", "04-so-ki-6-ft-39redboy", { lyrics: [DB, RED] }, ["Douglas Busta", "39Redboy"]),
    t("05", "sono triste e caco.", "05-sono-triste-e-caco"),
    t("06", "blue hair", "06-blue-hair"),
    t("07", "piccolo ME", "07-piccolo-me"),
    t("08", "Patto d'Achille ft. Gador", "08-patto-d-achille-ft-gador", { lyrics: [DB, GADOR], produced: [DB, GADOR] }, ["Douglas Busta", "Gador"]),
    t("09", "Stop the EMOTIONS", "09-stop-the-emotions"),
    t("10", "sensibileh! ft. Deffy", "10-sensibileh-ft-deffy", { lyrics: [DB, DEFFY] }, ["Douglas Busta", "Deffy"]),
    t("11", "ma che ho fatto mo??...", "11-ma-che-ho-fatto-mo"),
    t("12", "NO TIME!", "12-no-time"),
    t("13", "GET OUT!", "13-get-out"),
    t("14", "LOOK UP!", "14-look-up"),
    t("15", "1 normale (Bonus Track)", "15-1-normale-bonus-track")
  ];
  window.CHAOSCORE_IG = function (handle) { return "https://www.instagram.com/" + handle + "/"; };
})();
