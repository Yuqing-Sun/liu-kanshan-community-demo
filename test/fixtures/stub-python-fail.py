"""Bridge stub that fails, used to assert the Node adapter surfaces stderr."""

import sys

print("stub bridge exploded", file=sys.stderr)
sys.exit(3)
