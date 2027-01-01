"""Older libraries still ask for this."""
# needs: distutils
import os
import sys


class DistributionNotFound(Exception):
    pass


parse_version = lambda v: __import__('distutils.version').version.LooseVersion(v)
resource_filename = lambda pkg, name: os.path.join(os.path.dirname(sys.modules[pkg].__file__), name) if pkg in sys.modules else name
resource_stream = lambda pkg, name: open(resource_filename(pkg, name), 'rb')
resource_string = lambda pkg, name: resource_stream(pkg, name).read()
iter_entry_points = lambda *a, **k: iter([])


def get_distribution(n):
    return type('D', (), {'version': '1.0', 'project_name': n})
