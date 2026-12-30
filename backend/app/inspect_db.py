"""Usage : python -m app.inspect_db chemin/geocracy.db (lecture seule)"""
import json, sys
from .adapters import inspect
print(json.dumps(inspect(sys.argv[1]), indent=2, ensure_ascii=False))
