-- Planning de la semaine du 8 au 13 décembre : samedi 12 au soir, la table de 6 et deux des trois tables de 4 sont prises.
INSERT INTO reservations (date, service, table_number, covers, name) VALUES
  ('2026-12-08', 'dinner', 5, 4, 'M. et Mme Roussel'),
  ('2026-12-10', 'lunch', 1, 2, 'Mme Haddad'),
  ('2026-12-11', 'dinner', 6, 3, 'Famille Benoît'),
  ('2026-12-12', 'dinner', 8, 6, 'Comité de direction'),
  ('2026-12-12', 'dinner', 5, 4, 'Famille Lemoine'),
  ('2026-12-12', 'dinner', 6, 3, 'M. Garnier'),
  ('2026-12-13', 'lunch', 8, 5, 'Club de lecture'),
  ('2026-12-13', 'dinner', 8, 6, 'Anniversaire Morel');
