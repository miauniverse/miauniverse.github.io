# Mia — moteur vidéo réaliste
Prototype non déployé. Aucun téléchargement de modèle ni calcul GPU déclenché.
## Candidat initial
Wan 2.1 T2V 1.3B : https://github.com/Wan-Video/Wan2.1
Alternative : https://github.com/THUDM/CogVideo
Vérifier la licence du checkpoint exact avant exploitation commerciale.
## Validation préalable
- Identifier le GPU, la VRAM disponible, la RAM et l'espace disque.
- Installer le modèle dans un environnement isolé sur une machine autorisée.
- Tester un clip court avec le modèle officiel avant toute intégration.
- Mesurer temps, mémoire maximale et qualité.
## Contrat serveur
POST /video/jobs : demande authentifiée, retourne un identifiant.
GET /video/jobs/{id} : état et résultat du propriétaire uniquement.
Authentification côté serveur, quotas privés, modération des demandes, stockage temporaire et suppression des fichiers.
Aucun secret dans GitHub Pages. Aucun accès public au GPU. Aucun service payant sans accord.
## Critères de validation
Clip décodable, durée mesurée, absence d'erreur GPU, export vidéo lisible.
Le client existant ne constitue pas un serveur de génération.
