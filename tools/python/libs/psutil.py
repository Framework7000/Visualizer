# needs: gn_ai
"""psutil for CodeNext: numbers of a pretend computer, because a web page cannot see yours."""
from collections import namedtuple as _n

print_once = []


def _say():
    from gn_ai import _told
    if 'pc' not in _told:
        _told.add('pc')
        print('(practice numbers: a web page cannot look inside your computer)')


_mem, _disk, _bat = _n('svmem', 'total available percent used free'), _n('sdiskusage', 'total used free percent'), _n('sbattery', 'percent secsleft power_plugged')
cpu_percent = lambda interval=None, percpu=False: (_say(), [12.5, 30.1, 8.0, 21.4] if percpu else 18.0)[1]
cpu_count = lambda logical=True: 8 if logical else 4
virtual_memory = lambda: (_say(), _mem(16 * 2 ** 30, 9 * 2 ** 30, 43.8, 7 * 2 ** 30, 2 * 2 ** 30))[1]
disk_usage = lambda p='/': (_say(), _disk(512 * 2 ** 30, 200 * 2 ** 30, 312 * 2 ** 30, 39.1))[1]
sensors_battery = lambda: (_say(), _bat(80, 9000, False))[1]
boot_time = lambda: 1.76e9
pids = lambda: [1, 2, 3]
process_iter = lambda *a, **k: iter([])
