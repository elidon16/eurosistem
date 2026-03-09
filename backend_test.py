#!/usr/bin/env python3
"""
Backend API Testing for ElectroManager Application
Tests all critical API endpoints and functionality
"""

import requests
import sys
import json
from datetime import datetime, timedelta
from typing import Dict, Any, Optional

class ElectroManagerAPITester:
    def __init__(self, base_url="https://obra-manager-30.preview.emergentagent.com"):
        self.base_url = base_url.rstrip('/')
        self.api_url = f"{self.base_url}/api"
        self.token = None
        self.headers = {'Content-Type': 'application/json'}
        self.tests_run = 0
        self.tests_passed = 0
        self.failed_tests = []
        self.user_data = {}
        self.cantiere_data = {}

    def log(self, message: str, level: str = "INFO"):
        """Log messages with timestamp"""
        timestamp = datetime.now().strftime("%H:%M:%S")
        print(f"[{timestamp}] {level}: {message}")

    def run_test(self, name: str, method: str, endpoint: str, expected_status: int, 
                 data: Optional[Dict] = None, auth_required: bool = True) -> tuple:
        """Run a single API test and return (success, response_data)"""
        url = f"{self.api_url}/{endpoint.lstrip('/')}"
        headers = self.headers.copy()
        
        if auth_required and self.token:
            headers['Authorization'] = f'Bearer {self.token}'
        
        self.tests_run += 1
        self.log(f"🔍 Testing {name}: {method} {endpoint}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=30)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=30)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers, timeout=30)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers, timeout=30)
            else:
                raise ValueError(f"Unsupported method: {method}")
            
            success = response.status_code == expected_status
            
            if success:
                self.tests_passed += 1
                self.log(f"✅ PASSED - Status: {response.status_code}")
                try:
                    return True, response.json()
                except:
                    return True, {}
            else:
                self.log(f"❌ FAILED - Expected {expected_status}, got {response.status_code}")
                self.log(f"   Response: {response.text[:200]}")
                self.failed_tests.append({
                    'name': name,
                    'expected': expected_status,
                    'actual': response.status_code,
                    'response': response.text[:200]
                })
                try:
                    return False, response.json()
                except:
                    return False, {'error': response.text}
        
        except Exception as e:
            self.log(f"❌ FAILED - Error: {str(e)}", "ERROR")
            self.failed_tests.append({
                'name': name,
                'error': str(e)
            })
            return False, {'error': str(e)}

    def test_seed_data(self):
        """Ensure seed data exists"""
        self.log("🌱 Testing seed data creation")
        success, response = self.run_test(
            "Seed Data",
            "POST",
            "seed",
            200,
            auth_required=False
        )
        return success

    def test_login(self, username: str = "admin", password: str = "admin123"):
        """Test login and store token"""
        self.log("🔐 Testing authentication")
        success, response = self.run_test(
            "Admin Login",
            "POST",
            "auth/login",
            200,
            data={"username": username, "password": password},
            auth_required=False
        )
        
        if success and 'access_token' in response:
            self.token = response['access_token']
            self.user_data = response.get('user', {})
            self.log(f"✅ Logged in as {self.user_data.get('full_name', 'Unknown')}")
            return True
        else:
            self.log("❌ Login failed - cannot proceed with authenticated tests", "ERROR")
            return False

    def test_dashboard_stats(self):
        """Test dashboard statistics endpoint"""
        return self.run_test(
            "Dashboard Stats",
            "GET", 
            "stats/dashboard",
            200
        )

    def test_user_management(self):
        """Test user CRUD operations"""
        results = []
        
        # Test create capo_cantiere
        capo_data = {
            "username": f"capo_test_{datetime.now().strftime('%H%M%S')}",
            "password": "TestPass123!",
            "full_name": "Mario Rossi",
            "role": "capo_cantiere",
            "email": "mario.rossi@test.com",
            "phone": "+39 123 456 7890"
        }
        
        success, response = self.run_test(
            "Create Capo Cantiere",
            "POST",
            "users",
            200,
            data=capo_data
        )
        results.append(success)
        
        if success:
            self.user_data['capo_cantiere_id'] = response.get('id')
            self.user_data['capo_cantiere'] = response
        
        # Test create operaio
        operaio_data = {
            "username": f"operaio_test_{datetime.now().strftime('%H%M%S')}",
            "password": "TestPass123!",
            "full_name": "Giuseppe Verdi",
            "role": "operaio",
            "email": "giuseppe.verdi@test.com"
        }
        
        success, response = self.run_test(
            "Create Operaio",
            "POST",
            "users",
            200,
            data=operaio_data
        )
        results.append(success)
        
        if success:
            self.user_data['operaio_id'] = response.get('id')
            self.user_data['operaio'] = response
        
        # Test list users
        success, _ = self.run_test(
            "List Users",
            "GET",
            "users",
            200
        )
        results.append(success)
        
        # Test get users by role
        success, _ = self.run_test(
            "List Capo Cantiere Users",
            "GET",
            "users?role=capo_cantiere",
            200
        )
        results.append(success)
        
        return all(results)

    def test_cantiere_management(self):
        """Test cantiere CRUD operations"""
        results = []
        
        # Test create cantiere
        cantiere_data = {
            "name": f"Cantiere Test {datetime.now().strftime('%H:%M')}",
            "address": "Via Roma 123, Milano",
            "client_name": "Cliente Test S.r.l.",
            "client_phone": "+39 02 1234567",
            "capo_cantiere_id": self.user_data.get('capo_cantiere_id'),
            "start_date": datetime.now().strftime('%Y-%m-%d'),
            "estimated_end_date": (datetime.now() + timedelta(days=30)).strftime('%Y-%m-%d'),
            "budget": 50000.0,
            "description": "Cantiere di prova per testing"
        }
        
        success, response = self.run_test(
            "Create Cantiere",
            "POST",
            "cantieri",
            200,
            data=cantiere_data
        )
        results.append(success)
        
        if success:
            self.cantiere_data = response
            cantiere_id = response.get('id')
            
            # Test get cantiere
            success, _ = self.run_test(
                "Get Cantiere",
                "GET",
                f"cantieri/{cantiere_id}",
                200
            )
            results.append(success)
        
        # Test list cantieri
        success, _ = self.run_test(
            "List Cantieri",
            "GET",
            "cantieri",
            200
        )
        results.append(success)
        
        return all(results)

    def test_avanzamenti(self):
        """Test progress tracking"""
        if not self.cantiere_data.get('id'):
            self.log("❌ No cantiere available for avanzamenti test", "ERROR")
            return False
        
        cantiere_id = self.cantiere_data['id']
        
        avanzamento_data = {
            "cantiere_id": cantiere_id,
            "description": "Completato impianto elettrico piano terra",
            "progress_percentage": 25,
            "notes": "Tutto regolare, nessun problema riscontrato"
        }
        
        success, response = self.run_test(
            "Create Avanzamento",
            "POST",
            "avanzamenti",
            200,
            data=avanzamento_data
        )
        
        if success:
            # Test list avanzamenti
            success2, _ = self.run_test(
                "List Avanzamenti",
                "GET",
                f"avanzamenti?cantiere_id={cantiere_id}",
                200
            )
            return success and success2
        
        return success

    def test_materiali(self):
        """Test material requests"""
        if not self.cantiere_data.get('id'):
            self.log("❌ No cantiere available for materiali test", "ERROR")
            return False
        
        results = []
        cantiere_id = self.cantiere_data['id']
        
        materiale_data = {
            "cantiere_id": cantiere_id,
            "product_name": "Cavo 3x2.5mm",
            "quantity": 100,
            "unit": "m",
            "urgency": "normale",
            "notes": "Per completare impianto piano terra",
            "is_missing": True
        }
        
        success, response = self.run_test(
            "Create Material Request",
            "POST",
            "materiali",
            200,
            data=materiale_data
        )
        results.append(success)
        
        if success:
            materiale_id = response.get('id')
            
            # Test update materiale status
            success, _ = self.run_test(
                "Update Material Status",
                "PUT",
                f"materiali/{materiale_id}/status?status=delivered",
                200
            )
            results.append(success)
        
        # Test list materiali
        success, _ = self.run_test(
            "List Materiali",
            "GET",
            f"materiali?cantiere_id={cantiere_id}",
            200
        )
        results.append(success)
        
        return all(results)

    def test_presenze(self):
        """Test attendance tracking"""
        if not (self.cantiere_data.get('id') and self.user_data.get('operaio_id')):
            self.log("❌ Missing cantiere or operaio for presenze test", "ERROR")
            return False
        
        results = []
        
        presenza_data = {
            "cantiere_id": self.cantiere_data['id'],
            "operaio_id": self.user_data['operaio_id'],
            "date": datetime.now().strftime('%Y-%m-%d'),
            "hours_worked": 8.0,
            "notes": "Giornata regolare"
        }
        
        success, _ = self.run_test(
            "Create Presenza",
            "POST",
            "presenze",
            200,
            data=presenza_data
        )
        results.append(success)
        
        # Test list presenze
        success, _ = self.run_test(
            "List Presenze",
            "GET",
            f"presenze?cantiere_id={self.cantiere_data['id']}",
            200
        )
        results.append(success)
        
        return all(results)

    def test_prodotti(self):
        """Test products catalog"""
        results = []
        
        prodotto_data = {
            "name": "Cavo Elettrico 3x2.5mm",
            "code": "CAV001",
            "unit": "m",
            "cost_price": 2.50,
            "sell_price": 3.50,
            "category": "Cavi"
        }
        
        success, response = self.run_test(
            "Create Product",
            "POST",
            "prodotti",
            200,
            data=prodotto_data
        )
        results.append(success)
        
        # Test list products
        success, _ = self.run_test(
            "List Products",
            "GET",
            "prodotti",
            200
        )
        results.append(success)
        
        return all(results)

    def test_notifications(self):
        """Test notifications system"""
        results = []
        
        # Test get notifications
        success, _ = self.run_test(
            "Get Notifications",
            "GET",
            "notifiche",
            200
        )
        results.append(success)
        
        return all(results)

    def test_reports(self):
        """Test reporting functionality"""
        if not self.cantiere_data.get('id'):
            self.log("❌ No cantiere available for reports test", "ERROR")
            return False
        
        results = []
        cantiere_id = self.cantiere_data['id']
        
        # Test cantiere report
        success, _ = self.run_test(
            "Cantiere Report",
            "GET",
            f"report/cantiere/{cantiere_id}",
            200
        )
        results.append(success)
        
        # Test summary report
        success, _ = self.run_test(
            "Summary Report",
            "GET",
            "report/summary",
            200
        )
        results.append(success)
        
        return all(results)

    def run_all_tests(self):
        """Run comprehensive API test suite"""
        self.log("🚀 Starting ElectroManager API Test Suite")
        self.log(f"📡 Testing API at: {self.api_url}")
        
        # Test sequence
        test_results = {}
        
        # 1. Seed data
        test_results['seed'] = self.test_seed_data()
        
        # 2. Authentication (critical)
        if not self.test_login():
            self.log("❌ CRITICAL: Authentication failed - stopping tests", "ERROR")
            return self.generate_report()
        test_results['auth'] = True
        
        # 3. Dashboard stats
        test_results['dashboard'] = self.test_dashboard_stats()[0]
        
        # 4. User management
        test_results['users'] = self.test_user_management()
        
        # 5. Cantiere management
        test_results['cantieri'] = self.test_cantiere_management()
        
        # 6. Avanzamenti
        test_results['avanzamenti'] = self.test_avanzamenti()
        
        # 7. Material requests
        test_results['materiali'] = self.test_materiali()
        
        # 8. Attendance
        test_results['presenze'] = self.test_presenze()
        
        # 9. Products
        test_results['prodotti'] = self.test_prodotti()
        
        # 10. Notifications
        test_results['notifications'] = self.test_notifications()
        
        # 11. Reports
        test_results['reports'] = self.test_reports()
        
        return self.generate_report()

    def generate_report(self):
        """Generate final test report"""
        success_rate = (self.tests_passed / self.tests_run * 100) if self.tests_run > 0 else 0
        
        print("\n" + "="*60)
        print("🧪 ELECTROMANAGER API TEST RESULTS")
        print("="*60)
        print(f"📊 Tests Run: {self.tests_run}")
        print(f"✅ Tests Passed: {self.tests_passed}")
        print(f"❌ Tests Failed: {len(self.failed_tests)}")
        print(f"📈 Success Rate: {success_rate:.1f}%")
        
        if self.failed_tests:
            print(f"\n❌ FAILED TESTS ({len(self.failed_tests)}):")
            for i, test in enumerate(self.failed_tests, 1):
                print(f"  {i}. {test['name']}")
                if 'expected' in test:
                    print(f"     Expected: {test['expected']}, Got: {test['actual']}")
                if 'error' in test:
                    print(f"     Error: {test['error']}")
                if 'response' in test:
                    print(f"     Response: {test['response']}")
                print()
        
        print("="*60)
        
        # Return success if >80% tests pass
        return success_rate >= 80.0

def main():
    """Run the test suite"""
    tester = ElectroManagerAPITester()
    
    try:
        success = tester.run_all_tests()
        return 0 if success else 1
    except KeyboardInterrupt:
        print("\n⏹️  Tests interrupted by user")
        return 1
    except Exception as e:
        print(f"\n💥 Unexpected error: {e}")
        return 1

if __name__ == "__main__":
    sys.exit(main())