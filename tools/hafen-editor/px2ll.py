#!/usr/bin/env python3
"""Pixel eines Satellitenbilds → Breite/Länge:  python3 px2ll.py <satellit-id> <x> <y>"""
import json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
m = json.load(open(os.path.join(HERE, 'satellit', f'{sys.argv[1]}.json')))
n = 2 ** m['zoom']
tx = m['tile0'][0] + float(sys.argv[2]) / 256
ty = m['tile0'][1] + float(sys.argv[3]) / 256
print(round(math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * ty / n)))), 6), round(tx / n * 360 - 180, 6))
