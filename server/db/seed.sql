INSERT INTO menu_items (name, name_hi, aliases, category, price, is_veg, available, description)
VALUES
  ('Paneer Butter Masala', 'पनीर बटर मसाला', ARRAY['paneer', 'butter paneer', 'pbm'], 'Main Course', 260.00, TRUE, TRUE, 'Rich creamy tomato gravy with soft paneer cubes'),
  ('Dal Makhani', 'दाल मखनी', ARRAY['dal', 'black dal', 'makhani'], 'Main Course', 220.00, TRUE, TRUE, 'Slow-cooked black lentils with butter and cream'),
  ('Butter Chicken', 'बटर चिकन', ARRAY['murgh makhani', 'chicken'], 'Main Course', 320.00, FALSE, TRUE, 'Tandoori chicken simmered in spiced tomato butter gravy'),
  ('Chicken Biryani', 'चिकन बिरयानी', ARRAY['biryani', 'hyderabadi biryani'], 'Rice & Biryani', 290.00, FALSE, TRUE, 'Fragrant basmati rice layered with spiced chicken'),
  ('Veg Biryani', 'वेज बिरयानी', ARRAY['vegetable biryani', 'veg pulao'], 'Rice & Biryani', 230.00, TRUE, TRUE, 'Aromatic basmati rice cooked with mixed vegetables and spices'),
  ('Butter Naan', 'बटर नान', ARRAY['naan', 'roti'], 'Breads', 50.00, TRUE, TRUE, 'Soft tandoor-baked flatbread brushed with butter'),
  ('Garlic Naan', 'गार्लिक नान', ARRAY['lahsun naan'], 'Breads', 65.00, TRUE, TRUE, 'Tandoori naan topped with fresh garlic and coriander'),
  ('Masala Chai', 'मसाला चाय', ARRAY['chai', 'tea'], 'Beverages', 40.00, TRUE, TRUE, 'Indian spiced milk tea'),
  ('Mango Lassi', 'मैंगो लस्सी', ARRAY['lassi', 'aam lassi'], 'Beverages', 90.00, TRUE, TRUE, 'Chilled sweet yogurt drink blended with Alphonso mango'),
  ('Gulab Jamun', 'गुलाब जामुन', ARRAY['jamun', 'sweet', 'dessert'], 'Desserts', 80.00, TRUE, TRUE, 'Warm milk-solid dumplings soaked in cardamom sugar syrup')
ON CONFLICT DO NOTHING;
