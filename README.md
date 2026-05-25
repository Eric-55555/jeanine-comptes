# 📒 Mes Comptes — Jeanine

Application de gestion de finances personnelles pour Jeanine.

---

## 🚀 Déploiement en 5 étapes

### Étape 1 — Créer un compte GitHub
1. Va sur **github.com**
2. Clique **Sign up** → crée ton compte (email + mot de passe)

### Étape 2 — Créer un nouveau dépôt (repository)
1. Une fois connecté, clique le **+** en haut à droite → **New repository**
2. Nom : `jeanine-comptes`
3. Laisse tout le reste par défaut → clique **Create repository**

### Étape 3 — Uploader les fichiers
1. Dans ton nouveau dépôt, clique **uploading an existing file**
2. Glisse-dépose **tout le contenu** de ce dossier `jeanine-comptes`
3. Clique **Commit changes**

### Étape 4 — Connecter Vercel
1. Va sur **vercel.com** → **Sign up with GitHub**
2. Clique **New Project** → choisis le dépôt `jeanine-comptes`
3. Clique **Deploy** — Vercel fait tout automatiquement ✅
4. Ton app est en ligne ! Tu reçois une URL comme `jeanine-comptes.vercel.app`

### Étape 5 — Installer sur l'iPhone de Jeanine
1. Ouvre **Safari** sur son iPhone (pas Chrome !)
2. Va sur l'URL Vercel
3. Appuie sur l'icône **Partager** (le carré avec la flèche ↑)
4. Appuie sur **"Sur l'écran d'accueil"**
5. Appuie sur **Ajouter** — l'icône bleue apparaît ! 🎉

---

## 🔑 Clé API Anthropic

L'app utilise Claude pour les messages d'accueil et la détection de catégories.
La clé API est déjà configurée dans le code pour fonctionner dans l'interface Claude.
Si tu déploies en dehors de Claude, ajoute ta clé dans `src/App.js` dans la fonction `callClaude`.

---

## 📱 Fonctionnalités

- ✏️ Saisie rapide montant + description
- 🎙️ Saisie vocale en français
- 🤖 Catégorie détectée automatiquement par Claude
- 💬 Message d'accueil chaleureux lu à voix haute
- 🔄 Dépenses et revenus fixes automatiques
- 📊 Rapport quotidien / mensuel / annuel
- 📱 Fonctionne comme une vraie app sur iPhone
