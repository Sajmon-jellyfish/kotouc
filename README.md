# Kotouč

Osobní tréninkový deník. Běží celý v telefonu, nic nikam neposílá a po instalaci funguje bez internetu.

## Zprovoznění

1. Na GitHubu založ nový veřejný repozitář, třeba `kotouc`.
2. Klepni na **Add file**, pak **Upload files** a přetáhni sem všechny soubory z téhle složky (soubory, ne složku). Potvrď přes **Commit changes**.
3. Otevři **Settings**, vlevo **Pages**. U **Source** nech **Deploy from a branch**, vyber větev **main** a složku **/ (root)** a dej **Save**.
4. Za pár minut appka běží na `https://TVOJE-JMENO.github.io/kotouc/`.
5. Adresu otevři v Safari na iPhonu a přidej na plochu. Data zadávej až v appce z plochy.

Soubor s historií ani zálohy sem nenahrávej. Repozitář je veřejný.

## Aktualizace

Nahraj změněné soubory stejným způsobem. V `sw.js` zvyš číslo ve `VERSION`, jinak si telefon novou verzi nestáhne. Data v telefonu zůstanou.

## Soubory

- `app.js` obrazovky a ovládání
- `logic.js` doporučení váhy, skládání nového tréninku, rekordy a výpočty
- `exercises.js` katalog cviků a výchozí dny
- `store.js` ukládání, záloha a načtení
- `chart.js` graf
- `sw.js` offline režim

Písmo Sofia Sans Extra Condensed je pod licencí SIL OFL 1.1, viz `FONT-LICENSE.txt`.
