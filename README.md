# Parent-Child RAG Studio

Projet basé sur `main_1.py` (Parent-Child Chunking + Small-to-Big Retrieval).

- **Parents** = sections Markdown complètes (`MarkdownHeaderTextSplitter`) → envoyées au LLM
- **Enfants** = petits chunks de 120 caractères (`RecursiveCharacterTextSplitter`) + fil d'Ariane → vectorisés pour la recherche
- On cherche avec les enfants (précis), on répond avec les parents (contexte complet).

```
parent_child_rag/
├── back/    FastAPI + LangChain + Gemini
│   ├── main_1.py   code du cours (non modifié)
│   └── main.py     API qui réutilise main_1.py
└── front/   React (Vite) + Tailwind + Motion
    └── src/api.ts  toute la connexion au backend
```

## Ce qui a été ajouté au backend (`back/main.py`)

| Manque dans `main_1.py` | Ajout |
|---|---|
| `simulated_hits = child_index[:2]` | Vraie recherche vectorielle : `GoogleGenerativeAIEmbeddings` + `InMemoryVectorStore` sur les enfants |
| Pas de LLM | Réponse Gemini (`ChatGoogleGenerativeAI`) en streaming SSE à partir des parents |
| Document en dur | `POST /api/index` pour indexer n'importe quel Markdown |
| Seulement du Markdown | `POST /api/upload` : PDF (1 page = 1 section `## Page N`), TXT/MD (titres gardés, sinon paragraphes regroupés en `## Partie N`) |
| Clé API | `GOOGLE_API_KEY` dans `.env` (jamais dans le code), arrêt clair si absente |
| Sécurité | CORS limité au frontend, validation Pydantic (tailles max, `top_k` 1–10), upload limité (5 Mo, extensions autorisées, vérification `%PDF`), erreurs HTTP propres |

## Endpoints

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/health` | État du serveur |
| GET | `/api/default-document` | Document d'exemple de `main_1.py` |
| GET / POST | `/api/index` | Lire / construire l'index Parent-Enfant |
| POST | `/api/upload` | Upload PDF / TXT / MD → conversion Markdown + indexation |
| POST | `/api/search` | Enfants trouvés + parents (sans LLM) |
| POST | `/api/chat` | SSE : `sources`, puis les `token`, puis `[DONE]` |

## Lancer le projet

### Backend
```bash
cd back
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # puis mettre votre GOOGLE_API_KEY
python main.py              # http://127.0.0.1:8000  (docs : /docs)
```

### Frontend
```bash
cd front
npm install
cp .env.example .env        # VITE_API_URL=http://localhost:8000
npm run dev                 # http://localhost:5173
```
