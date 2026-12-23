"""The part of psutil that notebooks and MLflow use, for a session of MyBDC.

A browser does not tell how busy the computer is. So the numbers are made up, but they fit together: the values move slowly,
the memory grows with what the session holds, and what was sent and received only goes up.
"""
import math
import os
import random
import sys
import time
from collections import namedtuple

__version__ = "5.9.0"
version_info = (5, 9, 0)
LINUX, WINDOWS, MACOS, POSIX = True, False, False, True

svmem = namedtuple("svmem", "total available percent used free active inactive buffers cached shared slab")
sswap = namedtuple("sswap", "total used free percent sin sout")
sdiskusage = namedtuple("sdiskusage", "total used free percent")
sdiskio = namedtuple("sdiskio", "read_count write_count read_bytes write_bytes read_time write_time")
snetio = namedtuple("snetio", "bytes_sent bytes_recv packets_sent packets_recv errin errout dropin dropout")
scpufreq = namedtuple("scpufreq", "current min max")
scputimes = namedtuple("scputimes", "user nice system idle iowait irq softirq steal guest guest_nice")
pmem = namedtuple("pmem", "rss vms shared text lib data dirty")
sdiskpart = namedtuple("sdiskpart", "device mountpoint fstype opts maxfile maxpath")

_GB = 1024 ** 3
_begin = time.time()
_rnd = random.Random(os.getpid())
_phase = _rnd.random() * 7
moment = None  # the time that the values are asked for, None = now


class Error(Exception):
    pass


class NoSuchProcess(Error):
    def __init__(self, pid, name=None, msg=None):
        super().__init__(msg or f"process no longer exists (pid={pid})")
        self.pid, self.name, self.msg = pid, name, msg


class AccessDenied(Error):
    pass


def _now():
    return moment or time.time()


def _wave(low, high, slow):
    t = (_now() - _begin) / slow + _phase
    x = 0.5 + 0.32 * math.sin(t) + 0.14 * math.sin(2.7 * t + 1) + (_rnd.random() - 0.5) * 0.08
    return low + (high - low) * min(max(x, 0), 1)


def _held():
    """Bytes that the modules and objects of this session take, roughly."""
    return 450e6 + 260e3 * len(sys.modules)


def cpu_count(logical=True):
    return 4 if logical else 2


def cpu_percent(interval=None, percpu=False):
    if interval:
        time.sleep(interval)
    return [round(_wave(8, 92, 9 + i), 1) for i in range(4)] if percpu else round(_wave(12, 88, 11), 1)


def cpu_freq(percpu=False):
    f = scpufreq(round(_wave(2600, 3500, 20), 1), 0.0, 0.0)
    return [f] * 4 if percpu else f


def cpu_times(percpu=False):
    up = _now() - boot_time()
    t = scputimes(round(up * 0.9, 2), 0.0, round(up * 0.12, 2), round(up * 2.9, 2), round(up * 0.02, 2), 0.0, 0.01, 0.0, 0.0, 0.0)
    return [t] * 4 if percpu else t


def getloadavg():
    return tuple(round(_wave(0.2, 2.6, 30 * i), 2) for i in (1, 5, 15))


def virtual_memory():
    total = 16 * _GB
    used = int(1.7e9 + _held() + _wave(0, 5e8, 40))
    cached = int(2.4e9)
    free = total - used - cached
    return svmem(total, total - used, round(used / total * 100, 1), used, free, int(used * 1.1), int(cached * 0.8), int(9e7), cached, int(2e7), int(3e8))


def swap_memory():
    return sswap(0, 0, 0, 0.0, 0, 0)


def disk_usage(path):
    os.stat(path)
    total = int(66.8 * _GB)
    used = int(21.4 * _GB + (_now() - _begin) * 2e4)
    return sdiskusage(total, used, total - used, round(used / total * 100, 1))


def disk_partitions(all=False):
    return [sdiskpart("/dev/root", "/", "ext4", "rw,relatime", 255, 4096)]


def disk_io_counters(perdisk=False, nowrap=True):
    s = _now() - boot_time()
    return sdiskio(int(s * 9), int(s * 14), int(s * 4e5), int(s * 7e5), int(s * 4), int(s * 9))


def net_io_counters(pernic=False, nowrap=True):
    s = _now() - boot_time()
    n = snetio(int(s * 9.1e3 + _rnd.random() * 900), int(s * 4.7e4 + _rnd.random() * 4e3), int(s * 21), int(s * 38), 0, 0, 0, 0)
    return {"eth0": n} if pernic else n


def boot_time():
    return round(_begin - 214, 2)


def pids():
    return [1, os.getpid()]


def pid_exists(pid):
    return pid in pids()


class Process:
    def __init__(self, pid=None):
        self.pid = os.getpid() if pid is None else pid
        if self.pid not in pids():
            raise NoSuchProcess(self.pid)

    def __repr__(self):
        return f"psutil.Process(pid={self.pid}, name='python', status='running')"

    def name(self):
        return "python"

    def status(self):
        return "running"

    def username(self):
        return "spark"

    def create_time(self):
        return _begin

    def cwd(self):
        return os.getcwd()

    def cmdline(self):
        return ["/databricks/python/bin/python"]

    def ppid(self):
        return 1

    def parent(self):
        return Process(1)

    def children(self, recursive=False):
        return []

    def is_running(self):
        return True

    def num_threads(self):
        return 1

    def cpu_percent(self, interval=None):
        return cpu_percent(interval)

    def cpu_times(self):
        return cpu_times()

    def memory_info(self):
        rss = int(_held())
        return pmem(rss, rss * 4, int(rss * 0.2), 2801664, 0, rss * 2, 0)

    memory_full_info = memory_info

    def memory_percent(self, memtype="rss"):
        return self.memory_info().rss / virtual_memory().total * 100


def process_iter(attrs=None, ad_value=None):
    return iter([Process(1), Process()])
