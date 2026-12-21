import sqlite3
import unittest
from lxml import html
from cx_entries import entry_url, parse_sheet, shortlist

DAY='2026-12-20'


class EntriesTest(unittest.TestCase):
    def test_exact_row_and_provider(self):
        url='https://cyclocross24.com/files/pdf/startlist/2026-2027/koksijde_me_v1.pdf'
        def find(link,source='18683',category='men'):
            doc=html.fromstring(f'<div class="ri_row_sch"><a href="/race/18683/">Men Elite</a><a href="{link}">List</a></div>')
            return entry_url(doc,source,category,DAY)
        self.assertEqual(find(url),url)
        self.assertIsNone(find(url,'18684'))
        self.assertIsNone(find(url,category='women'))
        self.assertIsNone(find(url.replace('cyclocross24','example')))

    def test_two_columns_wrapped_row_and_substitute(self):
        pdf='''SUN 20 DEC 2026
Start Time: 13:40 Women Elite
Start List
    Nr Name       NAT YOB   UCI         Nr Name         NAT YOB UCI
     1 Example One FRA 1995  10          3 * Example Two BEL 2005 26
  S- 2 Reserve Rider
                   GER 1999  12
Entries / Nations: 3 / 3
Timing and results provided by ChronoRace'''
        kind,rows=parse_sheet(pdf,DAY,'women','13:40')
        self.assertEqual((kind,len(rows)),('start',2))
        self.assertEqual(rows[1],('Example Two','BEL','2005'))
        for invalid in ['Start Order','Men Elite','Entries / Nations: 7','13:45','SAT 19 DEC']:
            key={'Start Order':'Start List','Men Elite':'Women Elite','Entries / Nations: 7':'Entries / Nations: 3',
                 '13:45':'13:40','SAT 19 DEC':'SUN 20 DEC'}[invalid]
            with self.assertRaises(ValueError):
                parse_sheet(pdf.replace(key,invalid),DAY,'women','13:40')

    def test_history_requires_unique_identity_and_complete_rounds(self):
        db=sqlite3.connect(':memory:')
        db.execute('CREATE TABLE finishes(day,category,rider,nation,birth_year,position)')
        row=('Rider One','BEL','1990')
        db.executemany('INSERT INTO finishes VALUES(?,?,?,?,?,?)',
            [('2026-11-27','men',*row,i) if i==1 else ('2026-11-27','men','Other','FRA','1991',i) for i in range(1,21)])
        roster=[row,('Another Rider','BEL','1991'),('Third Rider','ITA','1990')]
        self.assertEqual(shortlist(roster,db,'2026-11-29','men')['riders'][0]['places'],[1])
        self.assertIsNone(shortlist(roster+[row],db,'2026-11-29','men'))
        self.assertIsNone(shortlist(roster,db,'2026-11-29','women'))
        self.assertIsNone(shortlist(roster,db,DAY,'men'))
