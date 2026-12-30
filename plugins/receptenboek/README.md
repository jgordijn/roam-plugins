# Receptenboek

Nederlandstalige Pi Roam-app voor het bestaande Receptenboek. Open de tegel op Home of kies **Receptenboek** in de appwisselaar. Zoek in gewone taal, filter op tijd, sterren of nog niet gekookt en open een recept. Vink ingrediënten en stappen af, reken porties om en bekijk foto's, reacties en eerdere aanpassingen. Alleen **Kookbeurt opslaan** schrijft naar het gezinsboek. Toevoegen, bewerken en AH-boodschappen openen in de bestaande webapp met diens eigen login.

## Boodschappen bij AH

Open een recept en kies onder **Ingrediënten** de knop **Boodschappen bij AH**. In een nieuw tabblad opent de boodschappenpagina van dat recept. Log zo nodig in bij het receptenboek. Kies daar het aantal porties en de ingrediënten: de aanpassingen en vinkjes uit Pi Roam gaan niet mee. De webapp gebruikt de bestaande AH-bridge voor zoeken en toevoegen. Pas na je bevestiging verandert je AH-lijst.

## Eenmalig koppelen

1. Maak op de **Pi-server** `~/.config/receptenboek/roam.json` met de twee HTTPS-origins van je vertrouwde installatie, zonder pad of sleutel. Bijvoorbeeld:

   ```json
   {"web":"https://boek.example.org","api":"https://api.example.org"}
   ```

2. Open Pi Roam via HTTPS of op localhost. Kies als Pi-eigenaar **Receptenboek → Koppelen**. Log zo nodig in met je passkey in het nieuwe tabblad. Het toestemmingsscherm van Receptenboek heet nog **Codex koppelen**. Controleer of **Pi Roam** toegang vraagt en of het terugkeeradres van jouw Pi is. Kies **Koppelen** en ga terug naar Pi Roam.
3. Onder **Koppeling** kun je opnieuw inloggen of lokaal ontkoppelen. Trek de toestemming ook in bij het receptenboek onder **Instellingen → Codex**. Een eerder opgeslagen handmatige sleutel blijft werken tot je opnieuw koppelt of ontkoppelt. Trek oude sleutels apart in.

Eén koppeling per Pi, alleen voor de eigenaar die de koppeling maakte. Geen tools voor agents. De Pi-server gebruikt Pi Auth en de MCP OAuth-client met PKCE. De callback gaat naar de door Pi toegelaten browser-origin. Tokens staan versleuteld in Pi Vault, gebonden aan de API-origin; Pi vernieuwt ze zo nodig bij gebruik. Je passkey blijft bij de bestaande login van het receptenboek.

Het receptenboek biedt één OAuth-scope (`recepten`), ook voor het toevoegen van recepten. Deze app gebruikt alleen `search_recipes`, `get_recipe` en `add_cook_log` via `/mcp`. De Pi-server haalt foto's op via tijdelijke links van dezelfde API, zonder het toegangstoken door te geven. De overzichtskaarten laden zodra ze in beeld komen: eerst een foto van het gerecht, anders het receptkaartje of een illustratie. Klik in een recept op de foto om die te vergroten. De afvinklijst en aangepaste porties gelden alleen zolang het recept open is. De app maakt geen eigen kopie van het boek.
