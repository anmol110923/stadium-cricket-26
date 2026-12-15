// Squad data. Edit freely to keep rosters current.
// Player format: "Name|Role|BowlStyle|Rating|Formats"
//   * prefix on name  = left-hand batter
//   Role: B batter, W wicket-keeper, A all-rounder, P bowler
//   BowlStyle: RF RFM RM LF LFM LM OB LB SLA SLC or - (does not bowl)
//   Rating: one number, or "bat/bowl" for all-rounders and tail-enders
//   Formats (optional): T Test, O ODI, I T20I — formats the player is currently picked for.
//     The auto Playing XI prefers players picked for the match's format.
// Sources (fetched 15 Dec 2026): national squads from each team's Wikipedia "Current squad" table;
// IPL squads are the IPL 2026 season rosters (retained + Dec 2025 auction) from Wikipedia's
// "List of 2026 Indian Premier League personnel changes". Ratings are game estimates.

const RAW = {
  international: [
    { id: 'IND', name: 'India', short: 'IND', colors: ['#1c4fa1','#f7941d'], players: [
      'Ruturaj Gaikwad|B|OB|84|O', 'Shubman Gill|B|OB|89|TO', 'Shreyas Iyer|B|LB|83|OI', '*Yashasvi Jaiswal|B|LB|87|TO',
      'Virat Kohli|B|RM|90|O', '*Devdutt Padikkal|B|OB|76|T', 'Rohit Sharma|B|OB|86|O', '*Vaibhav Sooryavanshi|B|SLA|74|I',
      '*Shivam Dube|A|RM|76/58|OI', '*Ravindra Jadeja|A|SLA|78/85|TO', 'Hardik Pandya|A|RFM|80/78|OI', '*Axar Patel|A|SLA|74/83|OI',
      'Nitish Kumar Reddy|A|RFM|72/68|TOI', '*Abhishek Sharma|A|SLA|84/62|I', '*Washington Sundar|A|OB|72/80|TOI', '*Manav Suthar|A|SLA|48/64|T',
      '*Ishan Kishan|W|-|78|OI', '*Rishabh Pant|W|-|85|T', 'KL Rahul|W|-|84|TO', 'Sanju Samson|W|-|80|I',
      '*Gurnoor Brar|P|RF|64|TOI', 'Jasprit Bumrah|P|RF|97|TOI', 'Akash Deep|P|RFM|79|T', 'Prasidh Krishna|P|RF|80|TOI',
      'Bhuvneshwar Kumar|P|RM|84|I', '*Arshdeep Singh|P|LFM|87|OI', 'Mohammed Siraj|P|RF|86|TOI', 'Varun Chakravarthy|P|LB|86|OI',
      '*Kuldeep Yadav|P|SLC|88|TOI' ] },
    { id: 'AUS', name: 'Australia', short: 'AUS', colors: ['#f5c400','#0b5d3b'], players: [
      '*Jack Clayton|B|-|74|T', 'Tim David|B|OB|80|I', '*Travis Head|B|OB|88|TOI', 'Marnus Labuschagne|B|LB|82|TO',
      '*Nic Maddinson|B|SLA|74|T', 'Mitchell Marsh|B|RM|80|OI', '*Matt Renshaw|B|OB|78|TOI', 'Steve Smith|B|LB|88|T',
      '*Cooper Connolly|A|SLA|70/66|TOI', 'Jack Edwards|A|RM|62/62|OI', 'Cameron Green|A|RFM|80/76|TOI', 'Michael Neser|A|RFM|70/68|T',
      'Mitchell Owen|A|RM|72/58|I', '*Oliver Peake|A|OB|70/68|O', 'Matthew Short|A|OB|76/60|OI', 'Marcus Stoinis|A|RM|77/66|I',
      'Beau Webster|A|OB|74/68|T', '*Alex Carey|W|-|79|TO', 'Josh Inglis|W|-|80|TOI', 'Xavier Bartlett|P|RFM|78|OI',
      'Mahli Beardman|P|RFM|76|OI', 'Scott Boland|P|RFM|85|T', 'Pat Cummins|P|RF|91|TO', 'Nathan Ellis|P|RFM|80|OI',
      '*Josh Hazlewood|P|RFM|90|TO', '*Spencer Johnson|P|LF|76|OI', 'Jhye Richardson|P|RF|74|T', '*Mitchell Starc|P|LF|89|TO',
      '*Matthew Kuhnemann|P|SLA|76|OI', 'Nathan Lyon|P|OB|87|T', 'Corey Rocchiccioli|P|OB|74|T', 'Adam Zampa|P|LB|85|OI' ] },
    { id: 'ENG', name: 'England', short: 'ENG', colors: ['#0a2a66','#d01c2a'], players: [
      'Tom Banton|B|OB|74|OI', 'Harry Brook|B|RM|89|TOI', 'Jordan Cox|B|-|70|TOI', 'Zak Crawley|B|-|78|TO',
      'Aneurin Donald|B|OB|73|I', '*Ben Duckett|B|-|83|TOI', 'Dan Lawrence|B|OB|75|TO', 'Ollie Pope|B|-|78|T',
      'Joe Root|B|OB|92|TO', 'Asa Tribe|B|OB|73|I', 'Rehan Ahmed|A|LB|71/69|OI', '*Jacob Bethell|A|SLA|78/62|TOI',
      '*Sam Curran|A|LFM|74/76|OI', 'Will Jacks|A|OB|78/64|TOI', 'Jamie Overton|A|RF|66/76|OI', 'Jos Buttler|W|-|85|OI',
      '*James Rew|W|-|73|T', 'Phil Salt|W|-|83|I', 'Jamie Smith|W|-|80|T', 'Jofra Archer|P|RF|89|TOI',
      'Gus Atkinson|P|RFM|84|TO', 'Sonny Baker|P|RF|77|TOI', 'Brydon Carse|P|RF|81|TO', 'Henry Crocombe|P|RFM|75|OI',
      'Saqib Mahmood|P|RFM|76|OI', 'Matthew Potts|P|RFM|76|T', 'Josh Tongue|P|RFM|80|TOI', 'Shoaib Bashir|P|OB|76|T',
      'Adil Rashid|P|LB|84|OI' ] },
    { id: 'SA', name: 'South Africa', short: 'SA', colors: ['#006a4e','#ffb612'], players: [
      '*Tony de Zorzi|B|OB|72|O', 'Dewald Brevis|B|LB|80|OI', 'Matthew Breetzke|B|-|76|I', '*Jordan Hermann|B|-|74|OI',
      '*Quinton de Kock|W|-|84|O', 'Tristan Stubbs|W|OB|81|OI', 'Corbin Bosch|A|RFM|66/74|O', '*Tiaan van Vuuren|A|LFM|70/68|OI',
      'Keshav Maharaj|P|SLA|83|O', 'Bjorn Fortuin|P|SLA|74|OI', 'Anrich Nortje|P|RF|82|O', 'Lungi Ngidi|P|RF|82|O',
      'Aiden Markram|B|OB|85', '*Ryan Rickelton|W|-|80', 'Temba Bavuma|B|-|82', '*David Miller|B|-|81',
      'Kyle Verreynne|W|-|76', 'Wiaan Mulder|A|RM|76/72', '*Marco Jansen|A|LF|72/86', 'Senuran Muthusamy|A|SLA|66/76',
      'George Linde|A|SLA|64/72', 'Kagiso Rabada|P|RF|91', 'Gerald Coetzee|P|RF|78', '*Nandre Burger|P|LFM|76',
      'Tabraiz Shamsi|P|SLC|80', 'Simon Harmer|P|OB|82' ] },
    { id: 'NZ', name: 'New Zealand', short: 'NZ', colors: ['#111111','#c9c9c9'], players: [
      'Muhammad Abbas|B|LFM|72|O', 'Finn Allen|B|-|78|I', 'Bevon Jacobs|B|-|72|I', '*Nick Kelly|B|-|72|O',
      'Rhys Mariu|B|-|72|O', '*Henry Nicholls|B|-|74|TO', 'Tim Robinson|B|-|72|I', 'Will Young|B|-|77|TO',
      '*Michael Bracewell|A|OB|70/72|TOI', '*Mark Chapman|A|SLA|76/55|OI', 'Daryl Mitchell|A|RM|85/52|TOI', 'Glenn Phillips|A|OB|80/66|TOI',
      '*Rachin Ravindra|A|SLA|83/68|TOI', '*Mitchell Santner|A|SLA|68/84|TOI', '*Devon Conway|W|-|82|TOI', 'Mitchell Hay|W|-|76|TOI',
      '*Tom Latham|W|-|81|TO', 'Kristian Clarke|P|RM|74|OI', 'Jacob Duffy|P|RFM|80|TOI', 'Matthew Fisher|P|RFM|74|TO',
      'Lockie Ferguson|P|RF|83|I', 'Matt Henry|P|RFM|87|TOI', 'Kyle Jamieson|P|RFM|82|TOI', 'Will O\'Rourke|P|RF|80|TOI',
      'Michael Rae|P|RFM|72|T', 'Adithya Ashok|P|LB|72|O', '*Ajaz Patel|P|SLA|72|T', 'Ish Sodhi|P|LB|78|I' ] },
    { id: 'PAK', name: 'Pakistan', short: 'PAK', colors: ['#01411c','#a8d08d'], players: [
      '*Saim Ayub|B|OB|80|TOI', 'Babar Azam|B|OB|86|TOI', '*Imam-ul-Haq|B|LB|72|TO', 'Irfan Khan|B|RFM|72|OI',
      '*Shan Masood|B|RFM|74|T', 'Hasan Nawaz|B|-|72|OI', 'Abdul Samad|B|-|72|I', '*Saud Shakeel|B|SLA|78|TO',
      'Abdullah Shafique|B|OB|76|TO', '*Fakhar Zaman|B|SLA|79|OI', 'Asif Afridi|A|SLA|66/64|T', 'Salman Ali Agha|A|OB|78/64|TOI',
      '*Faheem Ashraf|A|RM|66/72|OI', 'Kamran Ghulam|A|SLA|68/66|TO', 'Aamir Jamal|A|RFM|66/64|T', 'Sajid Khan|A|OB|48/77|T',
      '*Mohammad Nawaz|A|SLA|66/76|OI', '*Hussain Talat|A|RFM|68/58|OI', '*Khushdil Shah|A|SLA|68/58|OI', '*Haseebullah Khan|W|-|70|O',
      'Usman Khan|W|-|70|I', 'Mohammad Rizwan|W|-|83|TO', 'Abrar Ahmed|P|LB|80|TOI', '*Noman Ali|P|SLA|79|T',
      '*Sufiyan Muqeem|P|SLA|77|OI', 'Mohammad Abbas|P|RFM|70|T', '*Shaheen Shah Afridi|P|LF|88|TOI', 'Hasan Ali|P|RFM|76|TOI',
      'Kashif Ali|P|RM|70|T', 'Haris Rauf|P|RF|82|OI', 'Naseem Shah|P|RF|84|OI' ] },
    { id: 'SL', name: 'Sri Lanka', short: 'SL', colors: ['#0a2f80','#ffd200'], players: [
      'Avishka Fernando|B|RM|68|O', 'Nuwanidu Fernando|B|OB|70|OI', 'Pathum Nissanka|B|-|83|TOI', 'Pavan Rathnayake|B|OB|70|OI',
      'Pasindu Sooriyabandara|B|-|68|T', '*Sineth Jayawardene|B|OB|68|I', 'Dinesh Chandimal|W|-|76|T', 'Kusal Mendis|W|-|82|TOI',
      'Lahiru Udara|W|-|72|TOI', '*Sahan Arachchige|A|OB|66/64|OI', '*Charith Asalanka|A|OB|80/55|O', 'Dhananjaya de Silva|A|OB|78/66|T',
      'Wanindu Hasaranga|A|LB|68/86|OI', 'Janith Liyanage|A|RFM|72/56|OI', '*Kamindu Mendis|A|OB|81/60|TOI', 'Ramesh Mendis|A|OB|64/62|T',
      '*Milan Rathnayake|A|RFM|48/72|T', '*Sonal Dinusha|A|SLA|64/62|T', '*Dunith Wellalage|A|SLA|64/76|OI', 'Prabath Jayasuriya|P|SLA|80|T',
      'Maheesh Theekshana|P|OB|82|OI', 'Jeffrey Vandersay|P|LB|68|O', 'Keshara Nuwantha|P|OB|68|T', 'Vijayakanth Viyaskanth|P|LB|68|I',
      'Dushmantha Chameera|P|RF|78|OI', 'Asitha Fernando|P|RFM|78|TO', '*Lahiru Kumara|P|RF|76|T', 'Dilshan Madushanka|P|LFM|78|TOI',
      '*Eshan Malinga|P|RFM|72|TOI', 'Matheesha Pathirana|P|RF|82|I', 'Nuwan Thushara|P|RFM|74|I' ] },
    { id: 'BAN', name: 'Bangladesh', short: 'BAN', colors: ['#006a4e','#f42a41'], players: [
      '*Najmul Hossain Shanto|B|OB|78|TOI', 'Towhid Hridoy|B|OB|77|OI', 'Mahmudul Hasan Joy|B|OB|72|TI', '*Tanzid Hasan|B|-|74|OI',
      '*Mominul Haque|B|SLA|73|T', '*Soumya Sarkar|B|RFM|68|OI', '*Shadman Islam|B|SLA|72|T', 'Saif Hassan|B|OB|72|OI',
      'Mehidy Hasan Miraz|A|OB|74/80|TOI', 'Mahedi Hasan|A|OB|64/62|OI', '*Shamim Hossain|A|OB|70/56|I', '*Mohammad Saifuddin|A|RFM|62/60|I',
      'Mushfiqur Rahim|W|-|78|T', 'Litton Das|W|OB|79|TOI', 'Jaker Ali|W|-|72|TI', 'Nayeem Hasan|P|OB|66|T',
      'Rishad Hossain|P|LB|76|OI', '*Taijul Islam|P|SLA|80|TO', '*Tanvir Islam|P|SLA|66|I', '*Shoriful Islam|P|LFM|76|TOI',
      '*Taskin Ahmed|P|RF|80|TOI', '*Mustafizur Rahman|P|LFM|80|OI', 'Tanzim Hasan Sakib|P|RFM|74|OI', 'Khaled Ahmed|P|RM|68|TI',
      'Hasan Mahmud|P|RFM|76|TOI', 'Nahid Rana|P|RF|79|T' ] },
    { id: 'AFG', name: 'Afghanistan', short: 'AFG', colors: ['#0047ab','#d32011'], players: [
      'Ijaz Ahmad Ahmadzai|B|RM|68|I', '*Sediqullah Atal|B|-|74|TOI', 'Riaz Hassan|B|-|70|TO', 'Abdul Malik|B|OB|70|TO',
      'Rahmat Shah|B|LB|74|TO', '*Hashmatullah Shahidi|B|OB|75|TO', 'Ibrahim Zadran|B|RFM|82|TOI', '*Hazratullah Zazai|B|-|68|I',
      'Ismat Alam|A|RFM|64/62|T', 'Karim Janat|A|RM|68/62|TI', '*Nangeyalia Kharote|A|SLA|66/64|OI', 'Mohammad Nabi|A|OB|72/76|OI',
      'Gulbadin Naib|A|RFM|70/64|OI', 'Azmatullah Omarzai|A|RFM|76/78|TOI', '*Shahidullah|A|SLA|64/62|T', '*Ikram Alikhil|W|-|70|TO',
      'Rahmanullah Gurbaz|W|-|82|TOI', 'Mohammad Ishaq|W|-|68|I', 'Noor Ahmad|P|SLC|84|OI', 'Allah Mohammad Ghazanfar|P|OB|70|TO',
      'Rashid Khan|P|LB|93|TOI', '*Zahir Khan|P|SLC|68|T', 'Mujeeb Ur Rahman|P|OB|80|I', 'Zia-ur-Rehman|P|SLA|68|T',
      '*Fareed Ahmad|P|LFM|74|TOI', 'Fazalhaq Farooqi|P|LFM|81|OI', 'Naveen-ul-Haq|P|RFM|78|I', 'Naveed Zadran|P|RM|70|TO' ] },
    { id: 'WI', name: 'West Indies', short: 'WI', colors: ['#7b0041','#ffcc00'], players: [
      'Kevlon Anderson|B|-|66|T', '*Alick Athanaze|B|OB|72|TOI', 'Kraigg Brathwaite|B|OB|74|T', 'John Campbell|B|OB|72|TO',
      'Keacy Carty|B|RM|72|TOI', '*Shimron Hetmyer|B|-|78|OI', 'Brandon King|B|-|78|TOI', '*Evin Lewis|B|-|76|OI',
      'Rovman Powell|B|RFM|77|I', '*Sherfane Rutherford|B|RFM|77|OI', 'Roston Chase|A|OB|72/74|TOI', 'Justin Greaves|A|RM|70/64|TO',
      'Kavem Hodge|A|SLA|62/60|T', 'Jason Holder|A|RFM|72/80|I', 'Johann Layne|A|RFM|62/60|T', '*Khary Pierre|A|SLA|48/70|TOI',
      'Romario Shepherd|A|RFM|72/74|OI', 'Shamar Springer|A|RFM|64/62|OI', 'Shai Hope|W|-|83|TOI', '*Amir Jangoo|W|-|70|TOI',
      'Matthew Forde|P|RM|74|OI', 'Alzarri Joseph|P|RF|82|TOI', '*Shamar Joseph|P|RF|82|TOI', 'Anderson Phillip|P|RFM|66|T',
      'Kemar Roach|P|RFM|66|T', '*Jayden Seales|P|RFM|80|TOI', '*Akeal Hosein|P|SLA|79|OI', '*Gudakesh Motie|P|SLA|78|TOI',
      'Kevin Sinclair|P|OB|66|T' ] },
    { id: 'ZIM', name: 'Zimbabwe', short: 'ZIM', colors: ['#d40000','#ffd200'], players: [
      '*Craig Ervine|B|-|74|TO', '*Ben Curran|B|-|70|TO', 'Nick Welch|B|-|62|TI', 'Innocent Kaia|B|-|62|TI',
      'Tinashe Kamunhukamwe|B|-|60|O', 'Tashinga Musekiwa|B|-|60|I', 'Brian Bennett|B|-|76|TI', 'Takudzwanashe Kaitano|B|-|60|O',
      'Dion Myers|B|-|70|TI', 'Sikandar Raza|A|-|80/74|OI', '*Ryan Burl|A|-|70/58|OI', '*Milton Shumba|A|-|58/56|OI',
      'Wessly Madhevere|A|-|70/60|OI', '*Johnathan Campbell|A|-|58/56|TI', 'Tony Munyonga|A|-|56/54|O', 'Brendan Taylor|W|-|72|TOI',
      'Tafadzwa Tsiga|W|-|66|T', 'Clive Madande|W|-|66|TOI', '*Tadiwanashe Marumani|W|-|70|I', '*Wellington Masakadza|P|-|72|TOI',
      'Vincent Masekesa|P|-|68|T', 'Brandon Mavuta|P|-|62|TI', '*Richard Ngarava|P|-|76|TOI', 'Brad Evans|P|-|70|O',
      'Blessing Muzarabani|P|-|80|TOI', 'Trevor Gwandu|P|-|68|TOI', 'Tanaka Chivanga|P|-|70|T', 'Luke Jongwe|P|-|62|OI',
      'Tendai Chatara|P|-|74|TI' ] },
    { id: 'IRE', name: 'Ireland', short: 'IRE', colors: ['#169b62','#9bd5b4'], players: [
      'Ross Adair|B|SLA|60|I', 'Andrew Balbirnie|B|OB|74|TO', 'Cade Carmichael|B|RM|66|TO', 'Paul Stirling|B|OB|78|TOI',
      'Harry Tector|B|OB|77|TOI', 'Tim Tector|B|OB|64|I', 'Curtis Campher|A|RFM|72/68|TOI', 'Gareth Delany|A|LB|68/60|I',
      'George Dockrell|A|SLA|68/68|OI', 'Jordan Neill|A|RFM|58/56|TO', '*Ben Calitz|W|OB|62|OI', 'Stephen Doheny|W|OB|60|T',
      'Lorcan Tucker|W|-|74|TOI', 'Mark Adair|P|RFM|74|TOI', 'Josh Little|P|LFM|78|I', 'Barry McCarthy|P|RFM|74|TI',
      '*Liam McCarthy|P|RFM|66|TOI', 'Byron McDonough|P|RM|60|O', '*Jai Moondra|P|RFM|62|OI', 'Craig Young|P|RFM|72|TI',
      'Gavin Hoey|P|LB|68|TO', 'Matthew Humphreys|P|SLA|70|TI', '*Andy McBrine|P|OB|70|T', 'Ben White|P|LB|60|I' ] },
    { id: 'NED', name: 'Netherlands', short: 'NED', colors: ['#ff6600','#21468b'], players: [
      'Colin Ackermann|B|OB|56|OI', '*Cedric de Lange|B|LB|54|O', 'Michael Levitt|B|RM|68|OI', 'Teja Nidamanuru|B|OB|70|OI',
      'Max O\'Dowd|B|OB|72|OI', '*Vikramjit Singh|B|RM|72|OI', 'Sikander Zulfiqar|B|RM|54|I', 'Bas de Leede|A|RFM|72/70|OI',
      'Zach Lion-Cachet|A|OB|64/55|OI', 'Roelof van der Merwe|A|SLA|62/72|OI', 'Tim Pringle|A|SLA|50/48|I', 'Saqib Zulfiqar|A|LB|50/48|I',
      'Noah Croes|W|-|64|OI', 'Scott Edwards|W|-|74|OI', 'Wesley Barresi|W|OB|54|O', 'Paul van Meekeren|P|RFM|72|OI',
      'Logan van Beek|P|RFM|72|OI', 'Vivian Kingma|P|RFM|56|OI', 'Fred Klaassen|P|LFM|70|OI', 'Kyle Klein|P|RM|68|OI',
      'Alex Roy|P|RFM|54|O', 'Timm van der Gugten|P|RFM|56|OI', '*Ben Fletcher|P|LM|54|I', '*Shariz Ahmad|P|LB|56|OI',
      '*Daniel Doram|P|SLA|56|OI', 'Aryan Dutt|P|OB|72|OI' ] },
    { id: 'SCO', name: 'Scotland', short: 'SCO', colors: ['#1c2c6b','#9fb4e0'], players: [
      'Richie Berrington|B|RFM|72|OI', 'Tom Bruce|B|OB|54|O', '*Oli Hairs|B|OB|54|I', 'Michael Jones|B|OB|66|OI',
      'Christopher McBride|B|RM|56|OI', 'Finlay McCreath|B|RFM|64|OI', '*George Munsey|B|RFM|74|OI', 'Liam Naylor|B|RM|56|OI',
      'Michael Leask|A|OB|66/68|OI', 'Brandon McMullen|A|RM|72/66|OI', 'Matthew Cross|W|-|68|OI', 'Charlie Tear|W|-|56|OI',
      'Charlie Cassell|P|RFM|70|OI', 'Brad Currie|P|LFM|56|OI', 'Josh Davey|P|RFM|54|O', 'Brad Wheal|P|RFM|72|OI',
      'Jasper Davidson|P|RF|56|OI', 'Jack Jarvis|P|RFM|64|OI', 'Mackenzie Jones|P|RF|56|OI', 'Safyaan Sharif|P|RFM|70|OI',
      'Chris Greaves|P|LB|66|OI', '*Mark Watt|P|SLA|74|OI', '*Oliver Davidson|P|SLA|54|I' ] },
    { id: 'NEP', name: 'Nepal', short: 'NEP', colors: ['#dc143c','#003893'], players: [
      'Kushal Bhurtel|B|LB|72|OI', 'Arjun Kumal|B|LB|54|O', 'Bhim Sharki|B|-|54|O', '*Ishan Pandey|B|OB|54|O',
      'Rohit Paudel|B|OB|74|OI', 'Sundeep Jora|B|-|62|OI', 'Aarif Sheikh|B|RM|64|OI', 'Aasif Sheikh|W|-|72|OI',
      'Anil Kumar Sah|W|-|56|OI', 'Binod Bhandari|W|-|54|O', 'Lokesh Bam|W|-|54|I', 'Dipendra Singh Airee|A|OB|74/66|OI',
      '*Gulsan Jha|A|RM|64/66|OI', '*Basir Ahamad|A|SLA|48/62|OI', '*Kushal Malla|A|SLA|70/60|I', 'Sompal Kami|P|RFM|70|OI',
      'Karan KC|P|RFM|68|OI', 'Nandan Yadav|P|RM|62|OI', 'Hemant Dhami|P|RM|56|OI', 'Sandeep Lamichhane|P|LB|78|OI',
      'Lalit Rajbanshi|P|SLA|70|O', '*Sher Malla|P|OB|56|OI', '*Shahab Alam|P|SLA|54|I' ] },
    { id: 'USA', name: 'USA', short: 'USA', colors: ['#002868','#bf0a30'], players: [
      'Shayan Jahangir|B|-|64|OI', 'Sanjay Krishnamurthi|B|SLA|56|OI', 'Saiteja Mukkamalla|B|OB|68|OI', 'Utkarsh Srivastava|B|OB|56|OI',
      '*Steven Taylor|A|OB|70/55|O', 'Milind Kumar|A|OB|68/55|OI', 'Shubham Ranjane|A|RM|52/50|OI', '*Shehan Jayasuriya|A|OB|52/50|OI',
      '*Harmeet Singh Baddhan|A|SLA|52/50|OI', 'Monank Patel|W|-|72|OI', 'Andries Gous|W|-|72|OI', 'Nosthush Kenjige|P|SLA|70|OI',
      '*Yasir Mohammad|P|LB|56|OI', '*Mohammad Mohsin|P|LB|54|I', 'Jessy Singh|P|RM|56|OI', 'Ali Khan|P|RFM|72|I',
      '*Shadley van Schalkwyk|P|RM|66|OI', '*Saurabh Netravalkar|P|LFM|74|OI', 'Stephen Wiig|P|LM|54|I', '*Ali Sheikh|P|RFM|54|I',
      'Rushil Ugarkar|P|RFM|62|I', 'Juanoy Drysdale|P|RFM|56|OI', '*Abhishek Paradkar|P|LM|56|OI', '*Ayan Desai|P|LM|54|I' ] },
    { id: 'UAE', name: 'UAE', short: 'UAE', colors: ['#00732f','#cf2027'], players: [
      'Muhammad Waseem|B|RM|74|OI', 'Alishan Sharafu|B|RM|68|OI', '*Harpreet Singh Bhatia|B|RM|56|OI', 'Sohaib Khan|B|-|56|OI',
      'Akshdeep Nath|B|RM|56|OI', '*Ethan D\'Souza|B|OB|60|I', 'Asif Khan|B|OB|66|OI', '*Muhammad Zohaib|B|OB|62|I',
      'Muhammad Farooq|A|LB|52/50|OI', '*Harshit Kaushik|A|SLA|60/62|I', 'Dhruv Parashar|A|OB|60/64|OI', 'Aayan Afzal Khan|A|SLA|50/48|O',
      'Rahul Chopra|W|-|62|OI', 'Aryansh Sharma|W|-|64|OI', '*Muhammad Jawadullah|P|LFM|66|OI', 'Matiullah Khan|P|RFM|60|I',
      'Muhammad Rohid|P|LFM|64|I', 'Junaid Siddique|P|RFM|68|OI', 'Zahid Ali|P|RM|54|O', 'Khuzaima Tanveer|P|RF|56|OI',
      '*Haider Ali|P|SLA|66|I', 'Zuhaib Zubair|P|LB|56|OI', 'Simranjeet Singh|P|SLA|56|OI' ] },
    { id: 'OMA', name: 'Oman', short: 'OMA', colors: ['#db161b','#008000'], players: [
      'Jatinder Singh|B|OB|68|OI', 'Ashish Odedara|B|-|56|OI', 'Karan Sonavale|B|OB|54|I', 'Khalid Kail|B|-|56|OI',
      '*Aamir Kaleem|A|SLA|68/66|OI', 'Bilal Shah|A|RM|50/48|I', '*Wasim Ali|A|SLA|62/55|OI', 'Aryan Bisht|A|RM|60/55|OI',
      'Mohammad Nadeem|A|RFM|62/64|OI', 'Sufyan Mehmood|A|RM|48/64|OI', 'Rafiullah|A|RFM|52/50|OI', '*Nadeem Khan|A|SLA|52/50|OI',
      'Muzahir Raza|A|RM|52/50|OI', 'Hammad Mirza|W|OB|64|OI', 'Vinayak Shukla|W|-|62|OI', 'Jay Odedra|P|OB|56|OI',
      '*Shakeel Ahmed|P|SLA|66|OI', 'Samay Shrivastava|P|LB|56|OI', 'Hasnain Shah|P|RFM|60|OI', '*Jiten Ramanandi|P|LM|62|OI',
      '*Shah Faisal|P|LFM|64|I' ] },
    { id: 'NAM', name: 'Namibia', short: 'NAM', colors: ['#003580','#d21034'], players: [
      'Niko Davin|B|LB|56|OI', 'Louren Steenkamp|B|OB|54|I', '*Jean-Pierre Kotze|B|-|56|OI', 'Malan Kruger|B|-|62|OI',
      'Dylan Leicher|B|RM|60|I', '*Michael van Lingen|B|LM|66|OI', 'Gerhard Erasmus|A|OB|72/64|OI', 'Shaun Fouché|A|RM|50/48|O',
      'Alexander Volschenk|A|RM|50/48|I', '*Jan Frylinck|A|LFM|64/68|OI', '*Jan Nicol Loftie-Eaton|A|LB|52/50|OI', 'JJ Smit|A|LFM|66/66|OI',
      '*Zane Green|W|-|66|OI', 'Jack Brassell|P|RM|62|OI', '*Tangeni Lungameni|P|LM|64|OI', 'Ben Shikongo|P|RFM|66|OI',
      'Simon Shikongo|P|RFM|54|I', 'Ruben Trumpelmann|P|LFM|72|OI', 'Jan-Izak de Villiers|P|RM|56|OI', 'Max Heingo|P|RM|54|I',
      'Bernard Scholtz|P|SLA|72|OI', 'Peter-Daniel Blignaut|P|SLA|56|OI' ] },
    { id: 'CAN', name: 'Canada', short: 'CAN', colors: ['#d80621','#ffffff'], players: [
      'Samit Gohel|B|SLA|54', '*Nicholas Kirton|B|OB|68', 'Sheel Patel|B|SLA|54', 'Pargat Singh|B|OB|60',
      '*Yuvraj Samra|B|RM|60', '*Aaditya Varadarajan|B|RM|54', '*Saad Bin Zafar|A|SLA|62/68', 'Warren Campbell|A|SLA|50/48',
      'Akhil Kumar|A|RM|50/48', 'Shivam Sharma|A|OB|50/48', 'Matthew Spoors|A|LB|50/48', 'Harsh Thaker|A|OB|62/55',
      'Toby Albert|W|OB|54', 'Shreyas Movva|W|-|64', 'Ali Nadeem|W|-|54', 'Hamza Tariq|W|-|54',
      'Ansh Patel|P|SLC|54', 'Sukhjinder Singh|P|SLA|54', 'Dillon Heyliger|P|RM|66', 'Kaleem Sana|P|LM|68',
      'Zahid Shirzad|P|RFM|54' ] },
  ],
  ipl: [
    { id: 'CSK', name: 'Chennai Super Kings', short: 'CSK', colors: ['#f9cd05','#0b4ea2'], players: [
      'Ruturaj Gaikwad|B|-|84', 'Sanju Samson|W|-|80', '*Shivam Dube|A|RM|76/58', 'Noor Ahmad|P|SLC|84',
      '*Khaleel Ahmed|P|LFM|80', 'MS Dhoni|W|-|76', 'Anshul Kamboj|P|RFM|76', 'Dewald Brevis|B|LB|80',
      'Gurjapneet Singh|P|LFM|70', 'Nathan Ellis|P|RFM|80', 'Jamie Overton|A|RF|66/76', '*Mukesh Choudhary|P|LFM|70',
      'Ramakrishna Ghosh|A|RFM|58/64', 'Shreyas Gopal|P|LB|70', 'Ayush Mhatre|B|OB|74', '*Urvil Patel|W|-|72',
      'Sarfaraz Khan|B|-|74', 'Matt Henry|P|RFM|87', 'Rahul Chahar|P|LB|76', '*Akeal Hosein|P|SLA|79',
      'Prashant Veer|A|SLA|62/70', 'Kartik Sharma|W|-|70', 'Zak Foulkes|P|RM|72', 'Matthew Short|A|OB|76/60',
      'Aman Khan|A|RM|62/58' ] },
    { id: 'MI', name: 'Mumbai Indians', short: 'MI', colors: ['#004ba0','#d1ab3e'], players: [
      'Jasprit Bumrah|P|RF|97', 'Hardik Pandya|A|RFM|80/78', 'Suryakumar Yadav|B|-|85', 'Rohit Sharma|B|OB|86',
      '*Trent Boult|P|LFM|85', 'Deepak Chahar|P|RM|80', '*Tilak Varma|B|OB|82', 'Will Jacks|A|OB|78/64',
      'Naman Dhir|A|OB|72/50', 'Allah Ghazanfar|P|OB|70', '*Sherfane Rutherford|B|RFM|77', 'Shardul Thakur|A|RM|58/74',
      '*Mitchell Santner|A|SLA|68/84', '*Ryan Rickelton|W|-|80', 'Corbin Bosch|A|RFM|66/74', 'Robin Minz|W|-|62',
      '*Raj Angad Bawa|A|RM|60/58', '*Ashwani Kumar|P|LFM|72', 'Raghu Sharma|P|LB|62', 'Mayank Markande|P|LB|72',
      '*Quinton de Kock|W|-|84', 'Danish Malewar|B|-|64', 'Mayank Rawat|A|OB|58/56', 'Mohammad Izhar|P|RFM|60',
      'Atharva Ankolekar|A|SLA|58/60' ] },
    { id: 'RCB', name: 'Royal Challengers Bengaluru', short: 'RCB', colors: ['#d1171b','#1a1a1a'], players: [
      'Virat Kohli|B|RM|90', '*Josh Hazlewood|P|RFM|90', 'Phil Salt|W|-|83', 'Rajat Patidar|B|OB|80',
      'Jitesh Sharma|W|-|75', 'Bhuvneshwar Kumar|P|RM|84', 'Rasikh Salam|P|RFM|72', '*Krunal Pandya|A|SLA|70/78',
      'Tim David|B|OB|80', 'Suyash Sharma|P|LB|74', '*Jacob Bethell|A|SLA|78/62', '*Devdutt Padikkal|B|OB|76',
      'Nuwan Thushara|P|RFM|74', 'Romario Shepherd|A|RFM|72/74', 'Swapnil Singh|A|SLA|56/66', 'Abhinandan Singh|P|RFM|64',
      '*Venkatesh Iyer|A|RM|76/52', 'Jacob Duffy|P|RFM|80', 'Jordan Cox|W|-|70', 'Satvik Deswal|A|OB|56/58',
      'Vicky Ostwal|P|SLA|62', 'Mangesh Yadav|P|LFM|62', 'Vihaan Malhotra|B|-|62', 'Kanishk Chouhan|A|OB|56/60' ] },
    { id: 'KKR', name: 'Kolkata Knight Riders', short: 'KKR', colors: ['#3a225d','#d4af37'], players: [
      '*Rinku Singh|B|OB|79', '*Sunil Narine|A|OB|72/86', 'Varun Chakravarthy|P|LB|86', 'Harshit Rana|P|RF|78',
      'Ramandeep Singh|A|RM|66/58', '*Angkrish Raghuvanshi|B|-|72', '*Vaibhav Arora|P|RFM|74', 'Ajinkya Rahane|B|-|78',
      'Rovman Powell|B|RFM|77', 'Manish Pandey|B|-|70', 'Umran Malik|P|RF|72', 'Anukul Roy|A|SLA|56/64',
      'Cameron Green|A|RFM|80/76', '*Rachin Ravindra|A|SLA|83/68', 'Finn Allen|B|-|78', 'Akash Deep|P|RFM|79',
      'Matheesha Pathirana|P|RF|82', 'Tejasvi Singh|W|-|62', 'Kartik Tyagi|P|RF|68', 'Prashant Solanki|P|LB|62',
      'Rahul Tripathi|B|-|72', 'Tim Seifert|W|-|74', 'Blessing Muzarabani|P|-|80', 'Sarthak Ranjan|B|-|62',
      'Daksh Kamra|A|SLA|56/58' ] },
    { id: 'SRH', name: 'Sunrisers Hyderabad', short: 'SRH', colors: ['#f26522','#111111'], players: [
      'Heinrich Klaasen|W|-|87', 'Pat Cummins|P|RF|91', '*Travis Head|B|OB|88', '*Abhishek Sharma|A|SLA|84/62',
      '*Ishan Kishan|W|-|78', 'Harshal Patel|P|RM|80', 'Nitish Kumar Reddy|A|RFM|72/68', '*Eshan Malinga|P|RFM|72',
      'Brydon Carse|P|RF|81', '*Jaydev Unadkat|P|LFM|74', '*Kamindu Mendis|A|OB|81/60', 'Zeeshan Ansari|P|LB|66',
      'Smaran Ravichandran|B|-|66', '*Aniket Verma|B|-|70', 'Harsh Dubey|A|SLA|58/66', 'Liam Livingstone|A|LB|78/62',
      'Shivam Mavi|P|RFM|68', 'Shivang Kumar|A|SLC|56/58', 'Salil Arora|W|-|62', 'Sakib Hussain|P|RFM|62',
      'Onkar Tarmale|P|RFM|58', 'Amit Kumar|B|-|58', 'Praful Hinge|P|RFM|60', 'Krains Fuletra|P|SLA|58',
      'Jack Edwards|A|RM|62/62' ] },
    { id: 'GT', name: 'Gujarat Titans', short: 'GT', colors: ['#1b2133','#d9b36c'], players: [
      'Rashid Khan|P|LB|93', 'Shubman Gill|B|OB|89', 'Jos Buttler|W|-|85', 'Mohammed Siraj|P|RF|86',
      'Kagiso Rabada|P|RF|91', 'Prasidh Krishna|P|RF|80', '*Sai Sudharsan|B|-|80', 'Rahul Tewatia|A|LB|72/58',
      '*Shahrukh Khan|B|OB|72', '*Washington Sundar|A|OB|72/80', '*Sai Kishore|P|SLA|76', 'Glenn Phillips|A|OB|80/66',
      '*Arshad Khan|A|LFM|58/64', '*Gurnoor Brar|P|RF|64', 'Ishant Sharma|P|RFM|74', 'Jayant Yadav|P|OB|66',
      'Kumar Kushagra|W|-|64', 'Anuj Rawat|W|-|62', '*Manav Suthar|A|SLA|48/64', '*Nishant Sindhu|A|SLA|60/60',
      'Ashok Sharma|P|RFM|60', 'Jason Holder|A|RFM|72/80', 'Tom Banton|B|-|74', 'Prithvi Raj|P|LFM|60',
      '*Luke Wood|P|LFM|74' ] },
    { id: 'DC', name: 'Delhi Capitals', short: 'DC', colors: ['#17479e','#ef1b23'], players: [
      '*Axar Patel|A|SLA|74/83', 'KL Rahul|W|-|84', '*Kuldeep Yadav|P|SLC|88', '*Mitchell Starc|P|LF|89',
      '*T. Natarajan|P|LFM|76', 'Tristan Stubbs|W|OB|81', 'Mukesh Kumar|P|RFM|74', '*Nitish Rana|A|OB|72/54',
      '*Abhishek Porel|W|-|74', 'Ashutosh Sharma|B|-|72', 'Sameer Rizvi|B|-|68', 'Dushmantha Chameera|P|RF|78',
      'Karun Nair|B|OB|74', 'Madhav Tiwari|A|RFM|58/58', '*Ajay Mandal|A|SLA|56/60', 'Tripurana Vijay|P|OB|58',
      'Vipraj Nigam|A|LB|58/68', '*David Miller|B|-|81', 'Prithvi Shaw|B|-|70', '*Ben Duckett|B|-|83',
      'Auqib Nabi|P|RFM|66', 'Pathum Nissanka|B|-|83', 'Kyle Jamieson|P|RFM|82', 'Lungi Ngidi|P|RF|82',
      'Sahil Parekh|B|-|58' ] },
    { id: 'PBKS', name: 'Punjab Kings', short: 'PBKS', colors: ['#dd1f2d','#a7a9ac'], players: [
      'Shreyas Iyer|B|LB|83', '*Arshdeep Singh|P|LFM|87', 'Yuzvendra Chahal|P|LB|84', 'Marcus Stoinis|A|RM|77/66',
      '*Marco Jansen|A|LF|72/86', '*Shashank Singh|B|RM|74', '*Nehal Wadhera|B|LB|72', 'Prabhsimran Singh|W|-|78',
      '*Priyansh Arya|B|-|76', 'Mitchell Owen|A|RM|72/58', 'Azmatullah Omarzai|A|RFM|76/78', 'Lockie Ferguson|P|RF|83',
      'Vijaykumar Vyshak|P|RFM|72', 'Yash Thakur|P|RFM|72', '*Harpreet Brar|P|SLA|72', 'Vishnu Vinod|W|-|62',
      'Xavier Bartlett|P|RFM|78', 'Pyla Avinash|B|-|58', '*Harnoor Pannu|B|-|62', 'Musheer Khan|A|SLA|62/58',
      'Suryansh Shedge|A|RM|58/56', '*Ben Dwarshuis|P|LFM|74', 'Praveen Dubey|P|LB|64', '*Cooper Connolly|A|SLA|70/66',
      'Vishal Nishad|P|LB|56' ] },
    { id: 'RR', name: 'Rajasthan Royals', short: 'RR', colors: ['#ea1a85','#254aa5'], players: [
      '*Yashasvi Jaiswal|B|LB|87', 'Riyan Parag|A|LB|78/60', '*Ravindra Jadeja|A|SLA|78/85', 'Dhruv Jurel|W|-|76',
      'Jofra Archer|P|RF|89', '*Shimron Hetmyer|B|-|78', 'Tushar Deshpande|P|RFM|74', 'Sandeep Sharma|P|RM|78',
      '*Nandre Burger|P|LFM|76', '*Sam Curran|A|LFM|74/76', '*Kwena Maphaka|P|LF|74', '*Vaibhav Sooryavanshi|B|SLA|74',
      'Donovan Ferreira|W|OB|70', 'Shubham Dubey|B|-|68', 'Yudhvir Singh|A|RFM|56/66', '*Lhuan-dre Pretorius|W|-|72',
      'Ravi Bishnoi|P|LB|80', 'Sushant Mishra|P|LFM|62', 'Yash Raj Punja|P|LB|58', '*Vignesh Puthur|P|SLC|64',
      'Adam Milne|P|RF|74', 'Kuldeep Sen|P|RF|68', 'Aman Rao|B|-|60', 'Ravi Singh|W|-|58',
      'Brijesh Sharma|P|RFM|58' ] },
    { id: 'LSG', name: 'Lucknow Super Giants', short: 'LSG', colors: ['#0057e2','#f28b00'], players: [
      '*Rishabh Pant|W|-|85', '*Nicholas Pooran|W|-|87', 'Mayank Yadav|P|RF|78', 'Mohammed Shami|P|RF|84',
      'Avesh Khan|P|RFM|76', 'Abdul Samad|B|LB|72', 'Ayush Badoni|B|OB|74', '*Mohsin Khan|P|LFM|74',
      'Mitchell Marsh|B|RM|80', 'Shahbaz Ahmed|A|SLA|64/68', 'Aiden Markram|B|OB|85', '*Manimaran Siddharth|P|SLA|64',
      'Matthew Breetzke|B|-|76', 'Akash Singh|P|LFM|64', '*Arjun Tendulkar|A|LFM|52/64', '*Arshin Kulkarni|A|RM|60/56',
      'Himmat Singh|B|-|64', 'Digvesh Rathi|P|LB|72', 'Prince Yadav|P|RFM|66', 'Wanindu Hasaranga|A|LB|68/86',
      'Anrich Nortje|P|RF|82', 'Mukul Choudhary|W|-|58', 'Naman Tiwari|P|LFM|58', 'Josh Inglis|W|-|80',
      'Akshat Raghuwanshi|B|-|58' ] },
  ],
};

const PACE = ['RF', 'RFM', 'RM', 'LF', 'LFM', 'LM'];

function parsePlayer(str, teamId, idx) {
  const [rawName, role, style, rating, forms] = str.split('|');
  const leftBat = rawName.startsWith('*');
  const name = rawName.replace('*', '');
  let bat, bowl;
  if (rating.includes('/')) {
    [bat, bowl] = rating.split('/').map(Number);
  } else {
    const r = Number(rating);
    if (role === 'P') { bowl = r; bat = 30 + Math.round((r % 7) * 2); }
    else if (role === 'A') { bat = r - 4; bowl = r - 4; }
    else { bat = r; bowl = style === '-' ? 8 : 34; }
  }
  return {
    id: `${teamId}-${idx}`, name, role, style, bat, bowl,
    hand: leftBat ? 'L' : 'R',
    pace: PACE.includes(style),
    bowlArm: style.startsWith('L') || style === 'SLA' || style === 'SLC' ? 'L' : 'R',
    keeper: role === 'W',
    forms: forms || null, // 'T','O','I' letters; null = available for every format
  };
}

function build(list, group) {
  return list.map((t) => ({ ...t, group, players: t.players.map((p, i) => parsePlayer(p, t.id, i)) }));
}

export const TEAMS = {
  international: build(RAW.international, 'international'),
  ipl: build(RAW.ipl, 'ipl'),
};

export const ALL_TEAMS = [...TEAMS.international, ...TEAMS.ipl];

export function teamById(id) {
  return ALL_TEAMS.find((t) => t.id === id);
}

export const STYLE_NAMES = {
  RF: 'Right-arm fast', RFM: 'Right-arm fast-medium', RM: 'Right-arm medium',
  LF: 'Left-arm fast', LFM: 'Left-arm fast-medium', LM: 'Left-arm medium',
  OB: 'Right-arm off-break', LB: 'Right-arm leg-break', SLA: 'Slow left-arm orthodox',
  SLC: 'Left-arm wrist spin', '-': '—',
};
