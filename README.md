# Bezdroża 4x4

Trójwymiarowa gra terenowa w otwartym świecie: 24 miejsca, 37 misji, 14 rodzajów podłoża, asfaltowa droga ze zjazdami, wydmy, góry, las i bagna, w których auto naprawdę grzęźnie. Działa w przeglądarce i jako aplikacja na Androida 7.0 lub nowszego.

**Aplikacja:** [android/bezdroza.apk](https://github.com/Sajmon12235/off-road/raw/main/android/bezdroza.apk)

## Jak działa aktualizacja

Aplikacja czyta `game/version.json` z gałęzi `main`. Gdy numer `build` jest wyższy niż w telefonie, lobby proponuje pobranie. Pobierane są tylko zmienione pliki, każdy ze sprawdzoną sumą SHA-256. Zapisy zostają.

Nowa wersja gry:

1. Zmień pliki w `game/`.
2. Uruchom `python3 tools/wersja.py 1.2 "Co nowego"`.
3. Wypchnij zmiany na `main`.

Zmiana samej aplikacji (`android/`) wymaga nowego APK: podnieś `SHELL` w `MainActivity.java` i użyj `tools/zbuduj_apk.sh` z tym samym kluczem podpisu. Klucza nie wolno dodawać do repozytorium.

## Uruchomienie na komputerze

`cd game && python3 -m http.server`, a potem otwórz `http://localhost:8000`.

## Licencje

- Model auta: "A Land Explorer (Free)" (https://sketchfab.com/3d-models/a-land-explorer-free-343551d39d87444997962ed73a924917), autor Danila Davydov (https://sketchfab.com/daniladavydov), licencja CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Zmiany: oddzielone koła, zmniejszone tekstury i siatka.
- Drugie auto: "U469" (https://sketchfab.com/3d-models/u469-b5a9f983a5a143f2a6994e083ef2b867), autor buh (https://sketchfab.com/buh-late), licencja CC BY 4.0. Zmiany: zmniejszone tekstury, inny format siatki (`tools/konwertuj_u469.py`), usunięte nieruchome mosty (`tools/usun_atrapy.py`).
- "Land Rover Defender" (https://sketchfab.com/3d-models/land-rover-defender-7c482fc5dffa419888482d104e1621d2), autor zhe_kan (https://sketchfab.com/zhe_kan), licencja CC BY 4.0. Zmiany: mniej trójkątów, mniejsze tekstury, inna tablica rejestracyjna, usunięte nieruchome mosty i zawieszenie.
- Mosty, wahacze i sprężyny: "My Suspension" (https://sketchfab.com/3d-models/my-suspension-1869f20769984799b007e16e7416aa5c), autor DRIVER-FIRE (https://sketchfab.com/DRIVER-FIRE), licencja CC BY 4.0. Zmiany: podział na ruchome części, mniej trójkątów, inne kolory.
- Wały napędowe: "Driveshaft" (https://sketchfab.com/3d-models/driveshaft-09b38796c78e49d6bbaf6b7fa63b856f), autor PolyPhantom (https://sketchfab.com/PolyPhantom), licencja CC BY 4.0. Zmiany: podział na ruchome części, mniej trójkątów, mniejsze tekstury.
- "Lada NIVA (1600)" (https://sketchfab.com/3d-models/lada-niva-1600-2c50095886bd4b679f06b3d85225b999), autor zhe_kan (https://sketchfab.com/zhe_kan), licencja CC BY 4.0. Zmiany: mniej trójkątów, mniejsze tekstury, proste koła, inna tablica rejestracyjna, usunięte drobiazgi z maski i nieruchome mosty.
- "Military-J33P-III" (https://sketchfab.com/3d-models/military-j33p-iii-8b0600622fa44ae28da0f8c03c7576a9), autor -X-ScornGames (https://sketchfab.com/XX-XX), licencja CC BY 4.0. Zmiany: uproszczona siatka, nowa tekstura, wycięte koła, podniesiona podłoga (`tools/konwertuj_j33p.py`).
- Stosy drewna: "Wood Pile Prop Shooting Game Lowpoly" (https://sketchfab.com/3d-models/wood-pile-prop-shooting-game-lowpoly-04d22ab1931345b58768a365c568cb29), autor 00amza (https://sketchfab.com/00amza), licencja CC BY 4.0. Zmiany: podział na dwa stosy, mniejsza skala i tekstury.
- Porzucone koła: "Wheels YA-101 for GAZ-69" (https://sketchfab.com/3d-models/wheels-ya-101-for-gaz-69-6ca384946eb14582bfb88c8dc935e4b3), autor dimal965 (https://sketchfab.com/dimal965), licencja CC BY 4.0. Zmiany: mniej trójkątów, mniejsze tekstury, osobne pojedyncze koło (`tools/konwertuj_dekoracje.py`).
- `tools/tekstura_skaly.py`: liczy bitmapy skał `skala.webp` i `skala_n.webp` od zera (własne, bez cudzych zdjęć).
- Szerokie terenowe koła: "3D Modeled Black Rims and Mud Tires" (https://sketchfab.com/3d-models/3d-modeled-black-rims-and-mud-tires-3d816cd7e1e34efbb68bce8e9eb8c9f0), autor bunnellrl1 (https://sketchfab.com/bunnellrl1), licencja CC BY 4.0. Zmiany: jedno koło ze stosu, mniej trójkątów, zmieniany kolor felgi (`tools/konwertuj_kola.py`).
- Opony: "Off-road Tires" (https://sketchfab.com/3d-models/off-road-tires-187ec95da53843cb83b0412bcd97e836), autor ROY (https://sketchfab.com/roy.gearloft.in), licencja CC BY 4.0. Zmiany: mniej trójkątów, inne kolory felg.
- Silniki benzynowe (Niva, U469): "E-type Jaguar, car engine, rev, idle ,mono.wav" (https://freesound.org/people/dan_audiofile/sounds/614700/), autor Dan_AudioFile (https://freesound.org/people/dan_audiofile/), licencja CC BY 4.0. Zmiany: pocięte na pętle, wyrównana wysokość i głośność, zmieniona barwa (`tools/nagrania.py`).
- Silniki diesla (Explorer, Defender, J33P): "Diesel car engine" (https://freesound.org/people/bojan_t95/sounds/507014/), autor bojan_t95 (https://freesound.org/people/bojan_t95/), licencja CC0 1.0. Zmiany: usunięty wiatr, pętle, wysokie obroty złożone z pojedynczych zapłonów (`tools/nagrania.py`).
- Opony i pozostałe dźwięki: liczone w kodzie gry (`game/sound.js`).
- three.js: MIT, `game/vendor/three-LICENSE.txt`.
- Saira Condensed: OFL, `game/vendor/saira-LICENSE.txt`.
