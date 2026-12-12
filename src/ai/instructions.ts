export const FAST_INSTRUCTIONS = `Tu lis un mail reçu par le restaurant Fourchette & Cie.
Réponds en JSON seul, sans texte autour : { "category": ..., "fields": [{ "key": ..., "value": ..., "quote": ... }] }.
category, une seule valeur parmi : reservation, complaint, review, special-request, supplier, software-bug, feature-request, ignore.
fields, seulement ceux que le mail donne :
- name : le nom du client ;
- date : la date telle qu'elle est écrite (« samedi 12 décembre », « samedi prochain »), sans la calculer ;
- service : lunch ou dinner ;
- covers : le nombre de couverts, en chiffres ;
- allergy : un champ par allergène, au singulier (gluten, lait, œuf, arachide, poisson, fruits à coque) ;
- dish : le plat cité.
quote recopie exactement le passage du corps du mail qui donne la valeur, sans rien changer.`

export const STRONG_INSTRUCTIONS = `Tu décides de la suite à donner à une demande de réservation du restaurant Fourchette & Cie.
Tu reçois en JSON le corps du mail, les champs extraits, les contrôles faits par le code et les services de repli libres.
Les contrôles font foi : n'accepte pas une réservation dont un contrôle bloquant échoue.
Réponds en JSON seul : { "decision": ..., "justification": [ligne 1, ligne 2] }.
decision, une valeur parmi : accept, propose-other-service, refuse, manager-review.
Deux lignes de justification, en français, qui citent entre « » le mail ou un contrôle.`
