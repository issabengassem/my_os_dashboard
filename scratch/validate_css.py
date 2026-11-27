import re

for fn in ['public/polish.css', 'public/dashboard.css', 'public/styles.input.css']:
    with open(fn, 'r', encoding='utf-8') as f:
        css = f.read()
    
    # check brace balance
    open_b = css.count('{')
    close_b = css.count('}')
    print(f"{fn}: '{open_b}' open braces, '{close_b}' close braces -> {'BALANCED' if open_b == close_b else 'MISMATCH'}")
    
    # check for obvious syntax errors like unclosed strings or comments
    open_c = css.count('/*')
    close_c = css.count('*/')
    print(f"  Comments: {open_c} open, {close_c} close -> {'BALANCED' if open_c == close_c else 'MISMATCH'}")

