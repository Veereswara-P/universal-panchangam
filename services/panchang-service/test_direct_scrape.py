import asyncio
import urllib.request
from core.scraper_engine import parse_panchang_html

async def main():
    req = urllib.request.Request('https://www.drikpanchang.com/panchang/day-panchang.html?geoname-id=1253102&date=15/09/2026', headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req) as response:
        html = response.read().decode('utf-8')
    res = parse_panchang_html('drik_panchang', html)
    print("ALL:", res)

if __name__ == '__main__':
    asyncio.run(main())
