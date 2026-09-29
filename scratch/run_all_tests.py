import os
import sys
import subprocess
import glob
import time

try:
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
except Exception:
    pass

test_dir = os.path.join(os.path.dirname(__file__), '..', 'testsprite_tests')
test_files = sorted(glob.glob(os.path.join(test_dir, 'TC*.py')))

print(f"==================================================")
print(f"🚀 RUNNING TESTSPRITE SUITE: {len(test_files)} TESTS FOUND")
print(f"==================================================")

results = []
for test_path in test_files:
    test_name = os.path.basename(test_path)
    print(f"\n▶ Running: {test_name} ...", end=" ", flush=True)
    t0 = time.time()
    try:
        proc = subprocess.run(
            [sys.executable, test_path],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=40
        )
        elapsed = round(time.time() - t0, 1)
        if proc.returncode == 0:
            print(f"✅ PASSED ({elapsed}s)")
            results.append((test_name, "PASS", elapsed, ""))
        else:
            err = proc.stderr.strip().splitlines()
            short_err = err[-1] if err else "Non-zero exit"
            for line in reversed(err):
                if "AssertionError" in line or "Error" in line:
                    short_err = line.strip()
                    break
            print(f"❌ FAILED ({elapsed}s) -> {short_err}")
            results.append((test_name, "FAIL", elapsed, proc.stderr.strip()))
    except subprocess.TimeoutExpired:
        elapsed = round(time.time() - t0, 1)
        print(f"⏱️ TIMEOUT ({elapsed}s)")
        results.append((test_name, "TIMEOUT", elapsed, "Timed out after 40s"))
    # Brief cooldown so dev server can recover before next test
    time.sleep(1.5)

print("\n" + "="*50)
print("📊 TEST SUMMARY")
print("="*50)
passed = sum(1 for r in results if r[1] == "PASS")
failed = sum(1 for r in results if r[1] != "PASS")
print(f"Total: {len(results)} | Passed: {passed} | Failed: {failed}")
for name, status, elapsed, err in results:
    if status != "PASS":
        print(f"\n❌ {name} ({status}):")
        lines = err.splitlines()[-6:] if err else []
        for l in lines:
            print(f"   {l}")

sys.exit(0 if failed == 0 else 1)
