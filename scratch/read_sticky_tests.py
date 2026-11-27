for fname in ['scratch/check_sticky_parents.py', 'scratch/verify_sticky_computed.py', 'scratch/verify_scroll_sticky.py']:
    try:
        with open(fname, 'r', encoding='utf-8') as f:
            print(f"=== {fname} ===")
            print(f.read()[:500])
    except Exception as e:
        print(e)

