# Congés professionnels

Vos jours de congé posés dans **Lucca**, **PayFit** ou **Factorial** arrivent dans Gladys : le réveil ne sonne pas pendant les vacances, le chauffage passe en mode « maison occupée » les jours de congé et repart en semaine la veille de la reprise. Sans logiciel RH, une **liste manuelle** fait la même chose, entièrement en local.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Congés professionnels** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration.

1. **Logiciel RH** : Lucca, PayFit, Factorial ou la liste manuelle.
2. **Identifiants des salariés** : un appareil Gladys est créé pour chacun. Séparez-les par des virgules et ajoutez un nom si vous voulez : `416, 512:Alice`. Inutile pour la liste manuelle.
3. Les accès du logiciel choisi :
   - **Lucca** : l'adresse (`monentreprise.ilucca.net`) et une clé d'API créée par un administrateur avec le droit de lire les absences. L'identifiant d'un salarié est le numéro qui figure dans l'adresse de son profil.
   - **PayFit** : l'identifiant de l'entreprise et une clé d'API avec le droit de lire les absences. L'identifiant d'un salarié est son identifiant de collaborateur.
   - **Factorial** : une clé d'API. L'identifiant d'un salarié est le numéro qui figure dans l'adresse de son profil.
   - **Liste manuelle** : les jours séparés par des virgules, par exemple `2026-12-21..2027-01-02, 2027-03-03 matin, 2027-03-04 après-midi`.
4. **Rythme de travail** : les jours travaillés (lundi à vendredi par défaut, décochez le mercredi pour un temps partiel), les jours fériés (France, Alsace-Moselle, Allemagne, Espagne ou aucun), le fuseau horaire et l'heure du rappel du soir (18 h par défaut).
5. Enregistrez, puis cliquez sur **Tester la connexion** : le nombre de périodes de congé trouvées s'affiche sous le bouton.

Les congés en attente de validation sont ignorés, sauf si vous cochez **Compter les congés en attente de validation**. Le logiciel RH est relu toutes les heures (réglable, 15 minutes minimum).

Les clés d'API restent dans votre Gladys et ne sont envoyées qu'au service choisi. Pour Lucca, seule une adresse en `ilucca.net` (ou `ilucca.ch`) est acceptée.

## Utilisation

Ajoutez l'appareil depuis l'onglet **Découverte**. Chaque salarié a :

| Fonction                            | Valeur                                                                  |
| ----------------------------------- | ----------------------------------------------------------------------- |
| En congé aujourd'hui / demain       | 1 si au moins une demi-journée de congé                                 |
| Jour travaillé aujourd'hui / demain | 1 si le jour est travaillé, non férié, et pas en congé toute la journée |
| Jours avant le prochain congé       | 0 pendant un congé, -1 si aucun congé n'est prévu dans l'année          |
| Prochain congé                      | texte : premier jour → dernier jour · type de congé                     |

Des jours de congé séparés seulement par un week-end ou un jour férié forment une seule période. Une demi-journée de congé compte comme un jour travaillé : vérifiez la partie du jour avec l'action « Vérifier un jour ».

## Scènes et tableaux de bord

**Déclencheurs** (filtrables par salarié) :

- **Congé ajouté** : un nouveau congé apparaît dans le logiciel RH. Variables : premier et dernier jour, nombre de jours, type, statut.
- **Congé demain** : la veille du premier jour de congé, à l'heure du rappel du soir. Idéal pour couper le réveil et baisser le chauffage. Variables : dates, nombre de jours, type, partie du premier jour (`full`, `morning`, `afternoon`) et date de reprise.
- **Reprise demain** : la veille du premier jour travaillé après un congé, à l'heure du rappel du soir. Idéal pour réactiver le réveil et programmer le préchauffage. Variables : date de reprise, dates du congé, nombre de jours.

Chaque déclencheur est émis une seule fois, même après un redémarrage.

**Actions** :

- **Actualiser les congés** : relit le logiciel RH tout de suite et renvoie l'état d'aujourd'hui et de demain, la date du prochain congé et le nombre de jours avant.
- **Vérifier un jour** : pour aujourd'hui + N jours, indique si le jour est travaillé, en congé (et quelle partie), ou férié.

Exemple de scène réveil : chaque jour à 6 h 30, condition « Jour travaillé aujourd'hui = 1 », puis allumer la lumière de la chambre.

**Widget de tableau de bord « Aperçu des congés »** : jours avant le prochain congé (en direct), état d'aujourd'hui et de demain, les prochains congés et un bouton **Actualiser**. Choisissez le salarié dans les réglages du widget.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-conges-professionnels-lucca-payfit-factorial/issues).
