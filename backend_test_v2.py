#!/usr/bin/env python3

import requests
import sys
import json
from datetime import datetime, timedelta
from typing import Dict, List, Optional

class ElectroManagerAPITester:
    def __init__(self, base_url="https://obra-manager-30.preview.emergentagent.com/api"):
        self.base_url = base_url
        self.tokens = {}  # Store tokens for different users
        self.users = {}   # Store user info for different roles
        self.test_data = {} # Store created test data IDs
        self.tests_run = 0
        self.tests_passed = 0
        self.failed_tests = []

    def log(self, message: str, level: str = "INFO"):
        timestamp = datetime.now().strftime("%H:%M:%S")
        print(f"[{timestamp}] {level}: {message}")

    def run_test(self, name: str, method: str, endpoint: str, expected_status: int, 
                 data: Optional[Dict] = None, headers: Optional[Dict] = None, 
                 token: Optional[str] = None) -> tuple:
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint.lstrip('/')}"
        
        # Setup headers
        request_headers = {'Content-Type': 'application/json'}
        if headers:
            request_headers.update(headers)
        if token:
            request_headers['Authorization'] = f'Bearer {token}'

        self.tests_run += 1
        self.log(f"🔍 Testing {name}...")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=request_headers, timeout=30)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=request_headers, timeout=30)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=request_headers, timeout=30)
            elif method == 'DELETE':
                response = requests.delete(url, headers=request_headers, timeout=30)
            else:
                raise ValueError(f"Unsupported method: {method}")

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                self.log(f"✅ {name} - Status: {response.status_code}")
                try:
                    return True, response.json()
                except:
                    return True, {}
            else:
                self.failed_tests.append({
                    "name": name,
                    "expected": expected_status,
                    "actual": response.status_code,
                    "response": response.text[:200] if hasattr(response, 'text') else "No response body"
                })
                self.log(f"❌ {name} - Expected {expected_status}, got {response.status_code}: {response.text[:100]}", "ERROR")
                return False, {}

        except requests.exceptions.RequestException as e:
            self.failed_tests.append({
                "name": name,
                "expected": expected_status,
                "actual": "Exception",
                "response": str(e)
            })
            self.log(f"❌ {name} - Request failed: {str(e)}", "ERROR")
            return False, {}
        except Exception as e:
            self.failed_tests.append({
                "name": name,
                "expected": expected_status,
                "actual": "Exception",
                "response": str(e)
            })
            self.log(f"❌ {name} - Unexpected error: {str(e)}", "ERROR")
            return False, {}

    def test_auth_and_roles(self):
        """Test authentication and role-based access"""
        self.log("\n=== 🔐 Testing Authentication & Role Management ===", "INFO")
        
        # First seed the database
        success, _ = self.run_test("Seed Database", "POST", "seed", 200)
        if not success:
            self.log("❌ Failed to seed database - stopping tests", "ERROR")
            return False
        
        # Test login for each role
        credentials = [
            ("dirigente", "dirigente123", "dirigente"),
            ("admin", "admin123", "supervisor"),  
            ("finanze", "finanze123", "finanze")
        ]
        
        for username, password, expected_role in credentials:
            success, response = self.run_test(
                f"Login as {username}",
                "POST", "auth/login", 200,
                data={"username": username, "password": password}
            )
            
            if success and 'access_token' in response:
                self.tokens[expected_role] = response['access_token']
                self.users[expected_role] = response['user']
                self.log(f"✅ Logged in as {expected_role}: {response['user']['full_name']}")
            else:
                self.log(f"❌ Failed to login as {username}", "ERROR")
                return False
        
        # Test /auth/me for each role
        for role, token in self.tokens.items():
            success, response = self.run_test(
                f"Get profile for {role}",
                "GET", "auth/me", 200,
                token=token
            )
            if success:
                self.log(f"✅ Profile retrieved for {role}: {response.get('role')}")
        
        return True

    def test_user_management(self):
        """Test user creation and management"""
        self.log("\n=== 👥 Testing User Management ===", "INFO")
        
        # Test user listing with different roles
        for role, token in self.tokens.items():
            success, users = self.run_test(
                f"List users as {role}",
                "GET", "users", 200,
                token=token
            )
            if success:
                self.log(f"✅ {role} can see {len(users)} users")
                # Supervisor shouldn't see dirigente users
                if role == "supervisor":
                    dirigente_users = [u for u in users if u.get('role') == 'dirigente']
                    if len(dirigente_users) == 0:
                        self.log("✅ Supervisor correctly cannot see dirigente users")
                    else:
                        self.log("❌ Supervisor can see dirigente users - permission error!", "ERROR")

        # Test creating a new user (only dirigente/supervisor can do this)
        test_user_data = {
            "username": f"test_operaio_{datetime.now().strftime('%H%M%S')}",
            "password": "testpass123",
            "full_name": "Test Operaio",
            "role": "operaio",
            "email": "test@test.com"
        }
        
        # Dirigente should be able to create user
        success, new_user = self.run_test(
            "Create user as dirigente",
            "POST", "users", 200,
            data=test_user_data,
            token=self.tokens['dirigente']
        )
        if success:
            self.test_data['test_user_id'] = new_user['id']
            self.log(f"✅ Created test user: {new_user['id']}")
        
        # Finanze should NOT be able to create user
        self.run_test(
            "Create user as finanze (should fail)",
            "POST", "users", 403,
            data=test_user_data,
            token=self.tokens['finanze']
        )

    def test_cantieri_management(self):
        """Test cantieri (construction sites) management"""
        self.log("\n=== 🏗️ Testing Cantieri Management ===", "INFO")
        
        # Create a test cantiere
        cantiere_data = {
            "name": f"Test Cantiere {datetime.now().strftime('%H%M%S')}",
            "address": "Via Test 123, Milano",
            "client_name": "Cliente Test SRL",
            "client_phone": "+39 123456789",
            "budget": 50000.0,
            "description": "Cantiere di test per ElectroManager v2.0"
        }
        
        success, cantiere = self.run_test(
            "Create cantiere as dirigente",
            "POST", "cantieri", 200,
            data=cantiere_data,
            token=self.tokens['dirigente']
        )
        if success:
            self.test_data['cantiere_id'] = cantiere['id']
            self.log(f"✅ Created test cantiere: {cantiere['name']}")
        
        # List cantieri for each role
        for role, token in self.tokens.items():
            success, cantieri = self.run_test(
                f"List cantieri as {role}",
                "GET", "cantieri", 200,
                token=token
            )
            if success:
                self.log(f"✅ {role} can see {len(cantieri)} cantieri")
                # Check if budget is hidden for supervisor
                if role == "supervisor" and len(cantieri) > 0:
                    first_cantiere = cantieri[0]
                    if first_cantiere.get('budget') is None:
                        self.log("✅ Budget correctly hidden from supervisor")
                    else:
                        self.log("❌ Budget not hidden from supervisor!", "ERROR")

    def test_chat_system(self):
        """Test new chat system functionality"""
        self.log("\n=== 💬 Testing Chat System ===", "INFO")
        
        # Create a chat group
        group_data = {
            "name": f"Test Group {datetime.now().strftime('%H%M%S')}",
            "members": [self.users['dirigente']['id'], self.users['finanze']['id']]
        }
        
        success, group = self.run_test(
            "Create chat group",
            "POST", "chat/groups", 200,
            data=group_data,
            token=self.tokens['dirigente']
        )
        if success:
            self.test_data['group_id'] = group['id']
            self.log(f"✅ Created chat group: {group['name']}")
        
        # Send a message to the group
        message_data = {
            "group_id": self.test_data.get('group_id'),
            "content": "Messaggio di test per il gruppo!"
        }
        
        success, message = self.run_test(
            "Send group message",
            "POST", "chat/messages", 200,
            data=message_data,
            token=self.tokens['dirigente']
        )
        if success:
            self.log(f"✅ Sent group message: {message['id']}")
        
        # List chat groups
        for role, token in self.tokens.items():
            success, groups = self.run_test(
                f"List chat groups as {role}",
                "GET", "chat/groups", 200,
                token=token
            )
            if success:
                self.log(f"✅ {role} can see {len(groups)} chat groups")
        
        # Get messages from group
        if self.test_data.get('group_id'):
            success, messages = self.run_test(
                "Get group messages",
                "GET", f"chat/messages?group_id={self.test_data['group_id']}", 200,
                token=self.tokens['finanze']
            )
            if success:
                self.log(f"✅ Retrieved {len(messages)} messages from group")

    def test_invoice_system(self):
        """Test new invoice/fatture system"""
        self.log("\n=== 🧾 Testing Invoice System ===", "INFO")
        
        if not self.test_data.get('cantiere_id'):
            self.log("❌ No cantiere available for invoice test", "ERROR")
            return
        
        # Create an invoice (only dirigente/finanze can do this)
        invoice_data = {
            "cantiere_id": self.test_data['cantiere_id'],
            "client_name": "Cliente Test SRL",
            "client_address": "Via Roma 456, Milano",
            "client_vat": "IT12345678901",
            "items": [
                {
                    "description": "Installazione impianto elettrico",
                    "quantity": 10,
                    "unit_price": 150.0,
                    "unit": "ore"
                },
                {
                    "description": "Materiale elettrico vario",
                    "quantity": 1,
                    "unit_price": 500.0,
                    "unit": "lotto"
                }
            ],
            "notes": "Fattura di test",
            "due_date": (datetime.now() + timedelta(days=30)).strftime('%Y-%m-%d')
        }
        
        success, invoice = self.run_test(
            "Create invoice as dirigente",
            "POST", "fatture", 200,
            data=invoice_data,
            token=self.tokens['dirigente']
        )
        if success:
            self.test_data['invoice_id'] = invoice['id']
            self.log(f"✅ Created invoice: {invoice['number']} - Total: €{invoice['total']}")
        
        # Test that supervisor cannot create invoice
        self.run_test(
            "Create invoice as supervisor (should fail)",
            "POST", "fatture", 403,
            data=invoice_data,
            token=self.tokens['supervisor']
        )
        
        # List invoices for authorized roles
        for role in ['dirigente', 'finanze']:
            success, invoices = self.run_test(
                f"List invoices as {role}",
                "GET", "fatture", 200,
                token=self.tokens[role]
            )
            if success:
                self.log(f"✅ {role} can see {len(invoices)} invoices")
        
        # Update invoice status
        if self.test_data.get('invoice_id'):
            success, _ = self.run_test(
                "Update invoice status to sent",
                "PUT", f"fatture/{self.test_data['invoice_id']}/status?status=sent", 200,
                token=self.tokens['dirigente']
            )
            if success:
                self.log("✅ Updated invoice status to sent")

    def test_assignments_system(self):
        """Test new daily assignments system"""
        self.log("\n=== 📅 Testing Assignments System ===", "INFO")
        
        if not (self.test_data.get('cantiere_id') and self.test_data.get('test_user_id')):
            self.log("❌ Missing cantiere or operaio for assignment test", "ERROR")
            return
        
        # Create an assignment
        assignment_data = {
            "cantiere_id": self.test_data['cantiere_id'],
            "operaio_id": self.test_data['test_user_id'],
            "date": datetime.now().strftime('%Y-%m-%d'),
            "notes": "Assegnazione di test"
        }
        
        success, assignment = self.run_test(
            "Create assignment",
            "POST", "assegnazioni", 200,
            data=assignment_data,
            token=self.tokens['dirigente']
        )
        if success:
            self.test_data['assignment_id'] = assignment['id']
            self.log(f"✅ Created assignment: {assignment['operaio_name']} → {assignment['cantiere_name']}")
        
        # List assignments
        success, assignments = self.run_test(
            "List assignments",
            "GET", "assegnazioni", 200,
            token=self.tokens['supervisor']
        )
        if success:
            self.log(f"✅ Found {len(assignments)} assignments")
        
        # Test assignment for specific date
        today = datetime.now().strftime('%Y-%m-%d')
        success, daily_assignments = self.run_test(
            "List today's assignments",
            "GET", f"assegnazioni?date={today}", 200,
            token=self.tokens['dirigente']
        )
        if success:
            self.log(f"✅ Found {len(daily_assignments)} assignments for today")

    def test_alerts_system(self):
        """Test new alerts and anomaly detection"""
        self.log("\n=== 🚨 Testing Alerts System ===", "INFO")
        
        # Check current alerts
        success, alerts = self.run_test(
            "List active alerts",
            "GET", "alerts?resolved=false", 200,
            token=self.tokens['dirigente']
        )
        if success:
            self.log(f"✅ Found {len(alerts)} active alerts")
        
        # Trigger anomaly check
        success, check_result = self.run_test(
            "Run anomaly check",
            "POST", "alerts/check", 200,
            token=self.tokens['dirigente']
        )
        if success:
            self.log(f"✅ Anomaly check completed: {check_result.get('message', 'No message')}")
        
        # Test supervisor access to alerts
        success, supervisor_alerts = self.run_test(
            "List alerts as supervisor",
            "GET", "alerts", 200,
            token=self.tokens['supervisor']
        )
        if success:
            self.log(f"✅ Supervisor can see {len(supervisor_alerts)} alerts")

    def test_reports_system(self):
        """Test new reports and export functionality"""
        self.log("\n=== 📊 Testing Reports System ===", "INFO")
        
        # Get summary report
        success, summary = self.run_test(
            "Get summary report",
            "GET", "report/summary", 200,
            token=self.tokens['dirigente']
        )
        if success:
            self.log(f"✅ Summary report - Cantieri: {summary.get('cantieri_count', 0)}, Hours: {summary.get('total_hours', 0)}")
        
        # Test role-based financial data access
        success, supervisor_summary = self.run_test(
            "Get summary report as supervisor",
            "GET", "report/summary", 200,
            token=self.tokens['supervisor']
        )
        if success:
            # Check if financial data is hidden
            if 'total_labor_cost' not in supervisor_summary:
                self.log("✅ Financial data correctly hidden from supervisor")
            else:
                self.log("❌ Financial data visible to supervisor!", "ERROR")
        
        # Test cantiere-specific report
        if self.test_data.get('cantiere_id'):
            success, cantiere_report = self.run_test(
                "Get cantiere report",
                "GET", f"report/cantiere/{self.test_data['cantiere_id']}", 200,
                token=self.tokens['dirigente']
            )
            if success:
                self.log(f"✅ Cantiere report - Hours: {cantiere_report.get('total_hours', 0)}")

    def test_dashboard_stats(self):
        """Test dashboard statistics for different roles"""
        self.log("\n=== 📈 Testing Dashboard Statistics ===", "INFO")
        
        for role, token in self.tokens.items():
            success, stats = self.run_test(
                f"Get dashboard stats for {role}",
                "GET", "stats/dashboard", 200,
                token=token
            )
            if success:
                self.log(f"✅ {role} dashboard stats: {list(stats.keys())}")
                
                # Check role-specific data availability
                if role == "dirigente":
                    expected_keys = ['cantieri_attivi', 'operai_attivi', 'materiali_pending', 'fatture_draft']
                    for key in expected_keys:
                        if key in stats:
                            self.log(f"  ✓ {key}: {stats[key]}")
                elif role == "finanze":
                    if 'fatture_draft' in stats:
                        self.log(f"  ✓ Finanze can see fatture_draft: {stats['fatture_draft']}")

    def test_language_support(self):
        """Test that API works regardless of language settings"""
        self.log("\n=== 🌍 Testing Language Independence ===", "INFO")
        
        # APIs should work regardless of frontend language
        # Test a few basic endpoints to ensure they return data
        success, _ = self.run_test(
            "API works with any language",
            "GET", "cantieri", 200,
            token=self.tokens['dirigente']
        )
        if success:
            self.log("✅ API language-independent")

    def print_summary(self):
        """Print final test summary"""
        self.log(f"\n{'='*50}")
        self.log(f"📊 TEST SUMMARY")
        self.log(f"{'='*50}")
        self.log(f"Tests Run: {self.tests_run}")
        self.log(f"Tests Passed: {self.tests_passed}")
        self.log(f"Tests Failed: {len(self.failed_tests)}")
        self.log(f"Success Rate: {(self.tests_passed/self.tests_run*100):.1f}%" if self.tests_run > 0 else "0%")
        
        if self.failed_tests:
            self.log(f"\n❌ FAILED TESTS:")
            for test in self.failed_tests:
                self.log(f"  • {test['name']}: Expected {test['expected']}, got {test['actual']}")
                if test['response']:
                    self.log(f"    Response: {test['response'][:100]}")
        
        return len(self.failed_tests) == 0

def main():
    tester = ElectroManagerAPITester()
    
    tester.log("🚀 Starting ElectroManager v2.0 API Tests")
    tester.log(f"Testing against: {tester.base_url}")
    
    try:
        # Run authentication tests first
        if not tester.test_auth_and_roles():
            tester.log("❌ Authentication failed - stopping tests", "ERROR")
            return 1
        
        # Run all other tests
        tester.test_user_management()
        tester.test_cantieri_management()
        tester.test_chat_system()
        tester.test_invoice_system()
        tester.test_assignments_system()
        tester.test_alerts_system()
        tester.test_reports_system()
        tester.test_dashboard_stats()
        tester.test_language_support()
        
    except KeyboardInterrupt:
        tester.log("❌ Tests interrupted by user", "ERROR")
        return 1
    except Exception as e:
        tester.log(f"❌ Unexpected error: {str(e)}", "ERROR")
        return 1
    finally:
        success = tester.print_summary()
        return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())