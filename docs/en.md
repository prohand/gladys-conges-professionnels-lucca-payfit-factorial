# Congés professionnels

Your days off booked in **Lucca**, **PayFit** or **Factorial** reach Gladys: the alarm stays silent during your holidays, the heating switches to "someone is home" on days off and back to the weekday schedule the evening before you return. Without an HR tool, a **manual list** does the same, fully locally.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Congés professionnels** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab of the integration.

1. **HR service**: Lucca, PayFit, Factorial or the manual list.
2. **Employee ids**: one Gladys device is created for each. Separate them with commas and add a name if you like: `416, 512:Alice`. Not needed for the manual list.
3. The access to the chosen service:
   - **Lucca**: the address (`mycompany.ilucca.net`) and an API key created by an administrator allowed to read the leaves. An employee id is the number in the address of their profile.
   - **PayFit**: the company id and an API key allowed to read the absences. An employee id is their collaborator id.
   - **Factorial**: an API key. An employee id is the number in the address of their profile.
   - **Manual list**: days separated by commas, e.g. `2026-12-21..2027-01-02, 2027-03-03 am, 2027-03-04 pm`.
4. **Working schedule**: the working days (Monday to Friday by default, untick Wednesday for a part-time job), the public holidays (France, Alsace-Moselle, Germany, Spain or none), the time zone and the evening reminder hour (6 pm by default).
5. Save, then click **Test the connection**: the number of leave periods found shows under the button.

Leave awaiting approval is ignored, unless you tick **Count leave awaiting approval**. The HR service is read every hour (adjustable, 15 minutes minimum).

The API keys stay in your Gladys and are only sent to the chosen service. For Lucca, only an `ilucca.net` (or `ilucca.ch`) address is accepted.

## Usage

Add the device from the **Discovery** tab. Each employee has:

| Feature                      | Value                                                               |
| ---------------------------- | ------------------------------------------------------------------- |
| On leave today / tomorrow    | 1 with at least half a day of leave                                 |
| Working day today / tomorrow | 1 on a scheduled day, not a public holiday, not a full day of leave |
| Days until next leave        | 0 during a leave, -1 when no leave is planned in the coming year    |
| Next leave                   | text: first day → last day · leave type                             |

Days of leave separated only by a weekend or a public holiday form one period. Half a day of leave still counts as a working day: check the part of the day with the "Check a day" action.

## Scenes and dashboards

**Triggers** (filterable by employee):

- **Leave added**: a new leave appears in the HR service. Variables: first and last day, number of days, type, status.
- **Leave starts tomorrow**: the evening before the first day of leave, at the evening reminder hour. Ideal to turn the alarm off and lower the heating. Variables: dates, number of days, type, part of the first day (`full`, `morning`, `afternoon`) and return date.
- **Back to work tomorrow**: the evening before the first working day after a leave, at the evening reminder hour. Ideal to set the alarm again and schedule the preheating. Variables: return date, leave dates, number of days.

Each trigger fires once only, even across a restart.

**Actions**:

- **Refresh the leave**: reads the HR service now and returns today's and tomorrow's status, the start of the next leave and the days until then.
- **Check a day**: for today + N days, tells whether the day is worked, on leave (and which part), or a public holiday.

Wake-up scene example: every day at 6:30, condition "Working day today = 1", then turn the bedroom light on.

**"Leave overview" dashboard widget**: days until the next leave (live), today's and tomorrow's status, the upcoming leave and a **Refresh** button. Pick the employee in the widget settings.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-conges-professionnels-lucca-payfit-factorial/issues).
