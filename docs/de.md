# Congés professionnels

Ihre in **Lucca**, **PayFit** oder **Factorial** eingetragenen Urlaubstage kommen in Gladys an: Der Wecker bleibt im Urlaub stumm, die Heizung schaltet an freien Tagen auf „jemand ist zu Hause“ und am Vorabend der Rückkehr wieder auf den Wochenplan. Ohne HR-Software leistet eine **manuelle Liste** dasselbe, vollständig lokal.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **Congés professionnels** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** der Integration.

1. **HR-Software**: Lucca, PayFit, Factorial oder die manuelle Liste.
2. **Mitarbeiter-IDs**: Für jede wird ein Gladys-Gerät angelegt. Durch Kommas trennen, optional mit Namen: `416, 512:Alice`. Für die manuelle Liste nicht nötig.
3. Die Zugangsdaten der gewählten Software:
   - **Lucca**: die Adresse (`meinefirma.ilucca.net`) und ein von einem Administrator erstellter API-Schlüssel mit Leserecht für Abwesenheiten. Die Mitarbeiter-ID ist die Zahl in der Adresse seines Profils.
   - **PayFit**: die Firmen-ID und ein API-Schlüssel mit Leserecht für Abwesenheiten. Die Mitarbeiter-ID ist seine Collaborator-ID.
   - **Factorial**: ein API-Schlüssel. Die Mitarbeiter-ID ist die Zahl in der Adresse seines Profils.
   - **Manuelle Liste**: Tage durch Kommas getrennt, z. B. `2026-12-21..2027-01-02, 2027-03-03 am, 2027-03-04 pm`.
4. **Arbeitsrhythmus**: die Arbeitstage (standardmäßig Montag bis Freitag, für Teilzeit z. B. Mittwoch abwählen), die Feiertage (Frankreich, Elsass-Mosel, Deutschland, Spanien oder keine), die Zeitzone und die Uhrzeit der Abenderinnerung (standardmäßig 18 Uhr).
5. Speichern und dann auf **Verbindung testen** klicken: Die Anzahl der gefundenen Urlaubszeiträume erscheint unter der Schaltfläche.

Noch nicht genehmigter Urlaub wird ignoriert, außer Sie aktivieren **Noch nicht genehmigten Urlaub mitzählen**. Die HR-Software wird stündlich gelesen (einstellbar, mindestens 15 Minuten).

Die API-Schlüssel bleiben in Ihrem Gladys und werden nur an den gewählten Dienst gesendet. Für Lucca wird nur eine Adresse unter `ilucca.net` (oder `ilucca.ch`) akzeptiert.

## Verwendung

Fügen Sie das Gerät im Reiter **Erkennung** hinzu. Jeder Mitarbeiter hat:

| Funktion                     | Wert                                                                       |
| ---------------------------- | -------------------------------------------------------------------------- |
| Heute / morgen im Urlaub     | 1 bei mindestens einem halben Urlaubstag                                   |
| Heute / morgen Arbeitstag    | 1 an einem Arbeitstag, der kein Feiertag und kein ganzer Urlaubstag ist    |
| Tage bis zum nächsten Urlaub | 0 während eines Urlaubs, -1 wenn im kommenden Jahr kein Urlaub geplant ist |
| Nächster Urlaub              | Text: erster Tag → letzter Tag · Urlaubsart                                |

Urlaubstage, die nur durch ein Wochenende oder einen Feiertag getrennt sind, bilden einen Zeitraum. Ein halber Urlaubstag zählt weiterhin als Arbeitstag: Prüfen Sie den Tagesteil mit der Aktion „Tag prüfen“.

## Szenen und Dashboards

**Auslöser** (nach Mitarbeiter filterbar):

- **Urlaub hinzugefügt**: Ein neuer Urlaub erscheint in der HR-Software. Variablen: erster und letzter Tag, Anzahl der Tage, Art, Status.
- **Urlaub beginnt morgen**: am Vorabend des ersten Urlaubstags zur Uhrzeit der Abenderinnerung. Ideal, um den Wecker auszuschalten und die Heizung abzusenken. Variablen: Daten, Anzahl der Tage, Art, Teil des ersten Tages (`full`, `morning`, `afternoon`) und Rückkehrdatum.
- **Arbeit beginnt morgen**: am Vorabend des ersten Arbeitstags nach einem Urlaub zur Uhrzeit der Abenderinnerung. Ideal, um den Wecker wieder zu stellen und das Vorheizen zu planen. Variablen: Rückkehrdatum, Urlaubsdaten, Anzahl der Tage.

Jeder Auslöser wird nur einmal ausgelöst, auch nach einem Neustart.

**Aktionen**:

- **Urlaub aktualisieren**: liest die HR-Software sofort und liefert den Stand von heute und morgen, den Beginn des nächsten Urlaubs und die Tage bis dahin.
- **Tag prüfen**: für heute + N Tage, ob der Tag ein Arbeitstag, ein Urlaubstag (und welcher Teil) oder ein Feiertag ist.

Beispiel für eine Weckszene: jeden Tag um 6:30 Uhr, Bedingung „Heute Arbeitstag = 1“, dann das Schlafzimmerlicht einschalten.

**Dashboard-Widget „Urlaubsübersicht“**: Tage bis zum nächsten Urlaub (live), Stand von heute und morgen, der kommende Urlaub und eine Schaltfläche **Aktualisieren**. Wählen Sie den Mitarbeiter in den Widget-Einstellungen.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Forum der Gladys-Community](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-conges-professionnels-lucca-payfit-factorial/issues).
